(function (root) {
  "use strict";

  var STAGES = [
    { id: "signed", label: "Signed" },
    { id: "design", label: "Design" },
    { id: "permit_submitted", label: "Permit submitted" },
    { id: "permit_approved", label: "Permit approved" },
    { id: "installed", label: "Installed" },
    { id: "inspection", label: "Inspection" },
    { id: "interconnection_submitted", label: "Interconnection submitted" },
    { id: "pto_granted", label: "PTO granted" }
  ];

  var STAGE_LIMITS = {
    signed: 5,
    design: 10,
    permit_submitted: 15,
    permit_approved: 7,
    installed: 6,
    inspection: 10,
    interconnection_submitted: 14
  };

  function stageIndex(id) {
    for (var i = 0; i < STAGES.length; i += 1) {
      if (STAGES[i].id === id) return i;
    }
    return -1;
  }

  function stageLabel(id) {
    var i = stageIndex(id);
    return i === -1 ? id : STAGES[i].label;
  }

  function norm(value) {
    return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function kw(value) {
    if (typeof value !== "number" || !isFinite(value)) return "";
    return value.toFixed(1);
  }

  function batteryLabel(job) {
    if (!job.battery) return "";
    if (job.batteryQty && job.batteryQty > 1) return job.batteryQty + " " + job.battery + " units";
    return job.battery;
  }

  function docPhase(doc, job) {
    if (!doc) return "na";
    if (doc.status === "not_required") return "na";
    if (doc.onlyRoof && doc.onlyRoof !== job.roof) return "na";
    if (job.stage === "pto_granted") return "closed";
    if (stageIndex(job.stage) >= stageIndex(doc.requiredFrom)) return "due";
    return "later";
  }

  function findDoc(job, id) {
    var docs = job.documents || [];
    for (var i = 0; i < docs.length; i += 1) {
      if (docs[i].id === id) return docs[i];
    }
    return null;
  }

  function packetCheck(job) {
    var issues = [];
    var docs = job.documents || [];
    for (var i = 0; i < docs.length; i += 1) {
      var doc = docs[i];
      if (docPhase(doc, job) !== "due") continue;
      if (doc.status === "missing" || doc.status === "not_started") {
        var missingVerb = doc.id === "photos" ? "are" : "is";
        issues.push({
          severity: "error",
          code: "missing",
          docId: doc.id,
          title: doc.name + " " + missingVerb + " missing",
          message: doc.name + " " + missingVerb + " missing from the packet."
        });
      } else if (doc.status === "unsigned") {
        var unsignedTitle = doc.id === "auth" ? "Unsigned customer authorization" : doc.name + " is unsigned";
        var unsignedMessage = doc.id === "auth"
          ? "Customer authorization is unsigned. Unsigned authorizations are a common reason an interconnection application returns to the queue."
          : doc.name + " is unsigned.";
        issues.push({
          severity: "error",
          code: "unsigned",
          docId: doc.id,
          title: unsignedTitle,
          message: unsignedMessage
        });
      }
    }

    var sld = findDoc(job, "sld");
    var spec = findDoc(job, "spec");
    if (sld && spec && docPhase(sld, job) === "due" && docPhase(spec, job) === "due" && sld.status === "complete" && spec.status === "complete") {
      if (norm(sld.inverterModel) && norm(spec.inverterModel) && norm(sld.inverterModel) !== norm(spec.inverterModel)) {
        issues.push({
          severity: "error",
          code: "mismatch",
          docId: "sld",
          title: "Inverter model on the SLD differs from the spec sheet",
          message: "Inverter model on the single-line diagram (" + sld.inverterModel + ") differs from the spec sheet (" + spec.inverterModel + ")."
        });
      }
      if (norm(sld.batteryModel) && norm(spec.batteryModel) && norm(sld.batteryModel) !== norm(spec.batteryModel)) {
        issues.push({
          severity: "error",
          code: "battery-mismatch",
          docId: "spec",
          title: "Battery model on the SLD differs from the spec sheet",
          message: "Battery model on the single-line diagram (" + sld.batteryModel + ") differs from the spec sheet (" + spec.batteryModel + ")."
        });
      }
    }

    if (job.battery && spec && docPhase(spec, job) === "due" && spec.status === "complete" && !norm(spec.batteryModel)) {
      issues.push({
        severity: "error",
        code: "battery-missing",
        docId: "spec",
        title: "Spec sheet is missing the battery",
        message: "This job includes a battery (" + batteryLabel(job) + "), but the equipment spec sheet lists no battery model."
      });
    }

    var ix = findDoc(job, "ix");
    if (ix && docPhase(ix, job) === "due" && ix.status !== "missing" && ix.status !== "not_started" && typeof ix.systemKw === "number") {
      if (Math.abs(ix.systemKw - job.systemKw) > 0.049) {
        issues.push({
          severity: "error",
          code: "kw-mismatch",
          docId: "ix",
          title: "Application kilowatts do not match the job file",
          message: "Interconnection application lists " + kw(ix.systemKw) + " kW, but the job file system size is " + kw(job.systemKw) + " kW."
        });
      }
    }

    return issues;
  }

  function riskReasons(job) {
    var reasons = [];
    if (job.stage === "pto_granted") return reasons;
    var limit = STAGE_LIMITS[job.stage];
    if (typeof limit === "number" && job.daysInStage > limit) {
      reasons.push(job.daysInStage + " days in " + stageLabel(job.stage) + " (sample threshold is " + limit + ").");
    }
    if (packetCheck(job).length) {
      reasons.push("Packet check found a missing, unsigned, or inconsistent item.");
    }
    return reasons;
  }

  function isAtRisk(job) {
    return riskReasons(job).length > 0;
  }

  function kpis(jobs) {
    var granted = [];
    var atRisk = [];
    var packetFixes = [];
    var active = [];
    var stageCounts = {};
    var i;
    for (i = 0; i < STAGES.length; i += 1) stageCounts[STAGES[i].id] = 0;
    for (i = 0; i < jobs.length; i += 1) {
      var job = jobs[i];
      if (stageCounts[job.stage] !== undefined) stageCounts[job.stage] += 1;
      if (job.stage === "pto_granted" && typeof job.daysToPto === "number") granted.push(job);
      else active.push(job);
      if (isAtRisk(job)) atRisk.push(job);
      if (packetCheck(job).length) packetFixes.push(job);
    }
    var avg = null;
    if (granted.length) {
      var sum = 0;
      for (i = 0; i < granted.length; i += 1) sum += granted[i].daysToPto;
      avg = sum / granted.length;
    }
    return {
      avg: avg,
      granted: granted,
      atRisk: atRisk,
      packetFixes: packetFixes,
      active: active,
      stageCounts: stageCounts
    };
  }

  function systemPhrase(job) {
    var phrase = kw(job.systemKw) + " kW solar system";
    if (job.battery && job.batteryQty && job.batteryQty > 1) {
      return phrase + " with " + job.batteryQty + " " + job.battery + " units";
    }
    if (job.battery) return phrase + " with a " + job.battery;
    return phrase;
  }

  function firstName(job) {
    return String(job.homeowner || "").split(" ")[0];
  }

  function issueLines(job) {
    var issues = packetCheck(job);
    if (!issues.length) return "";
    var lines = [];
    for (var i = 0; i < issues.length; i += 1) lines.push("- " + issues[i].message);
    return lines.join("\n");
  }

  function audience(job) {
    if (job.stage === "interconnection_submitted" || job.stage === "pto_granted") {
      return {
        who: job.utility,
        role: "interconnection desk",
        kind: "Utility"
      };
    }
    return {
      who: job.ahj,
      role: "permit and inspection desk",
      kind: "AHJ"
    };
  }

  function homeownerNext(job) {
    switch (job.stage) {
      case "signed":
        return "We are opening the design and the permit packet next. Please leave the system off until the utility grants Permission to Operate.";
      case "design":
        return "Design is in progress. We compare the single-line diagram with the equipment spec sheet before anything goes to the city.";
      case "permit_submitted":
        return job.ahj + " has the permit application. Review times vary by jurisdiction, and we follow up when a file sits.";
      case "permit_approved":
        return "The permit is approved. The crew will schedule installation. The system still stays off.";
      case "installed":
        return "The equipment is in place. Next is the city inspection, then interconnection with " + job.utility + ". Please leave the system off.";
      case "inspection":
        return "Inspection is the current step. After it passes, we file interconnection with " + job.utility + ".";
      case "interconnection_submitted":
        return job.utility + " has the interconnection application. A meter swap and Permission to Operate come after they accept the packet. We will tell you the day you can turn the system on.";
      case "pto_granted":
        return job.utility + " has granted Permission to Operate. You can turn the system on. If the monitoring app looks wrong, call the office before you reset breakers.";
      default:
        return "We will send the next status when the stage changes.";
    }
  }

  function composeHomeowner(job) {
    var issues = packetCheck(job);
    var caveat = "";
    if (issues.length && job.stage !== "pto_granted") {
      caveat = " Our office is correcting the packet before the next submission so the application does not go to the back of the queue.";
    }
    return [
      "Hi " + firstName(job) + ",",
      "",
      "Quick status on your " + systemPhrase(job) + " at " + job.address + ".",
      "",
      "Current stage: " + stageLabel(job.stage) + "." + caveat,
      homeownerNext(job),
      "",
      "This note was drafted for a project coordinator to approve. It has not been sent.",
      "",
      "— Hearthline Solar"
    ].join("\n");
  }

  function composeOffice(job) {
    var meta = audience(job);
    var issues = issueLines(job);
    var hold;
    if (job.stage === "pto_granted") {
      hold = "Permission to Operate is recorded on our job file. This note confirms the grant for the project folder. Please reply if your records show anything different.";
    } else if (issues) {
      hold = job.stage === "design" || job.stage === "signed" || job.stage === "permit_approved"
        ? "We are holding the next submission until the packet matches. Packet check found:\n" + issues
        : "Please keep this file from moving forward on a deficient packet. Packet check found:\n" + issues + "\n\nWe will send corrected pages. Please confirm whether the application is still in review.";
    } else if (job.stage === "permit_submitted" || job.stage === "interconnection_submitted") {
      hold = "The packet on our side is clear. It has been in this stage for " + job.daysInStage + " days. Please confirm it is in review, or tell us the one page you still need.";
    } else if (job.stage === "installed") {
      hold = "The array and equipment are installed. Please offer the next inspection window. As-built photos are " + (findDoc(job, "photos") && findDoc(job, "photos").status === "complete" ? "in the file." : "still being collected.");
    } else if (job.stage === "inspection") {
      hold = "We are on the inspection step for this residential solar" + (job.battery ? " and battery" : "") + " job. Please confirm the inspection result when it is recorded.";
    } else {
      hold = "This draft is the note we will send with the packet once design documents are complete. Nothing is ready to file today.";
    }
    return [
      "Hello " + meta.who + " " + meta.role.toLowerCase() + ",",
      "",
      "Follow-up on the residential solar project for " + job.homeowner + " at " + job.address + ". System size on our job file: " + kw(job.systemKw) + " kW. Stage: " + stageLabel(job.stage) + " (" + job.daysInStage + " days).",
      "",
      hold,
      "",
      "Thank you,",
      "Hearthline Solar project desk",
      "(Draft for a coordinator to approve. Not sent.)"
    ].join("\n");
  }

  function composeDraft(job, kind) {
    if (kind === "homeowner") return composeHomeowner(job);
    return composeOffice(job);
  }

  function subjectFor(job, kind) {
    if (kind === "homeowner") return "Status for " + job.homeowner;
    var meta = audience(job);
    return "Follow-up: " + job.homeowner + " · " + meta.kind;
  }

  function matchJob(text, jobs) {
    var hay = String(text || "").toLowerCase();
    var best = null;
    var bestScore = 0;
    for (var i = 0; i < jobs.length; i += 1) {
      var job = jobs[i];
      var score = 0;
      var parts = String(job.homeowner || "").toLowerCase().split(/\s+/);
      var last = parts[parts.length - 1];
      var first = parts[0];
      if (last && hay.indexOf(last) !== -1) score += 5;
      if (first && first.length > 2 && hay.indexOf(first) !== -1) score += 1;
      var street = String(job.address || "").split(",")[0].toLowerCase();
      if (street && hay.indexOf(street) !== -1) score += 6;
      var numMatch = street.match(/\d+/);
      var num = numMatch ? numMatch[0] : "";
      var words = street.replace(/\d+/g, " ").trim().split(/\s+/);
      var wordHit = false;
      for (var w = 0; w < words.length; w += 1) {
        if (words[w].length > 2 && hay.indexOf(words[w]) !== -1) wordHit = true;
      }
      if (num && hay.indexOf(num) !== -1 && wordHit) score += 4;
      if (score > bestScore) {
        bestScore = score;
        best = job;
      }
    }
    if (bestScore < 5) return null;
    return best;
  }

  root.PTOLogic = {
    STAGES: STAGES,
    STAGE_LIMITS: STAGE_LIMITS,
    stageIndex: stageIndex,
    stageLabel: stageLabel,
    kw: kw,
    batteryLabel: batteryLabel,
    docPhase: docPhase,
    packetCheck: packetCheck,
    riskReasons: riskReasons,
    isAtRisk: isAtRisk,
    kpis: kpis,
    audience: audience,
    composeDraft: composeDraft,
    subjectFor: subjectFor,
    matchJob: matchJob,
    systemPhrase: systemPhrase
  };
})(typeof window !== "undefined" ? window : globalThis);
