(function () {
  "use strict";

  var Logic = window.PTOLogic;
  var SEED = window.PTO_SEED;
  var STORAGE_KEY = "ptopilot.app.v1";

  if (!Logic || !SEED) {
    var broken = document.getElementById("main");
    if (broken) broken.textContent = "The sample workspace could not load its data files.";
    return;
  }

  var memoryStore = {};
  var storageMode = "local";

  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (err) {
      storageMode = "memory";
      return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (err) {
      storageMode = "memory";
      memoryStore[key] = value;
      return false;
    }
  }

  function storageRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (err) {
      storageMode = "memory";
      delete memoryStore[key];
    }
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function ensureDrafts(state) {
    if (!Array.isArray(state.drafts)) state.drafts = [];
    state.jobs.forEach(function (job) {
      ["ahj", "homeowner"].forEach(function (kind) {
        var id = job.id + ":" + kind;
        var found = false;
        for (var i = 0; i < state.drafts.length; i += 1) {
          if (state.drafts[i].id === id) found = true;
        }
        if (!found) {
          state.drafts.push({
            id: id,
            jobId: job.id,
            kind: kind,
            status: "pending",
            bodyOverride: null,
            frozenBody: null,
            approvedAt: null,
            discardedAt: null
          });
        }
      });
    });
  }

  function freshState() {
    var state = {
      version: 1,
      jobs: clone(SEED.jobs),
      playbooks: clone(SEED.playbooks),
      inbox: clone(SEED.inbox),
      drafts: []
    };
    ensureDrafts(state);
    return state;
  }

  function validState(stored) {
    if (!stored || stored.version !== 1) return false;
    if (!Array.isArray(stored.jobs) || stored.jobs.length !== SEED.jobs.length) return false;
    if (!Array.isArray(stored.playbooks) || !Array.isArray(stored.inbox) || !Array.isArray(stored.drafts)) return false;
    for (var i = 0; i < stored.jobs.length; i += 1) {
      if (!stored.jobs[i].id || !Array.isArray(stored.jobs[i].documents) || stored.jobs[i].documents.length < 6) return false;
    }
    return true;
  }

  function loadState() {
    var raw = storageGet(STORAGE_KEY);
    if (!raw) return freshState();
    try {
      var parsed = JSON.parse(raw);
      if (!validState(parsed)) return freshState();
      ensureDrafts(parsed);
      return parsed;
    } catch (err) {
      return freshState();
    }
  }

  var state = loadState();
  var ui = {
    view: "pipeline",
    jobId: null,
    query: "",
    riskOnly: false,
    draftFilter: "pending",
    editingDraftId: null,
    highlightPlaybook: null,
    scrollPlaybook: false,
    renderedView: "",
    focusSelector: "",
    hadJob: false
  };

  function save() {
    var ok = storageSet(STORAGE_KEY, JSON.stringify(state));
    var note = document.getElementById("storage-note");
    if (note && storageMode === "memory") {
      note.hidden = false;
      note.textContent = "This browser is not keeping storage for this page. Edits last until you close the tab.";
    }
    return ok || storageMode === "memory";
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getJob(id) {
    for (var i = 0; i < state.jobs.length; i += 1) {
      if (state.jobs[i].id === id) return state.jobs[i];
    }
    return null;
  }

  function getDraft(id) {
    for (var i = 0; i < state.drafts.length; i += 1) {
      if (state.drafts[i].id === id) return state.drafts[i];
    }
    return null;
  }

  function draftBody(draft, job) {
    if (draft.status === "approved" && draft.frozenBody) return draft.frozenBody;
    if (draft.bodyOverride) return draft.bodyOverride;
    return Logic.composeDraft(job, draft.kind);
  }

  function pendingDrafts() {
    return state.drafts.filter(function (draft) { return draft.status === "pending"; });
  }

  function unfiled() {
    return state.inbox.filter(function (item) { return !item.jobId; });
  }

  function roofLabel(roof) {
    return roof === "tile" ? "Concrete tile" : "Composition shingle";
  }

  function formatWhen(iso) {
    if (!iso) return "";
    var date = new Date(iso);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  }

  function humanList(items) {
    if (!items.length) return "";
    if (items.length === 1) return items[0];
    if (items.length === 2) return items[0] + " and " + items[1];
    return items.slice(0, -1).join(", ") + ", and " + items[items.length - 1];
  }

  function phaseLabel(phase) {
    if (phase === "due") return "Required now";
    if (phase === "later") return "Due later";
    if (phase === "closed") return "In the closed packet";
    return "Not required";
  }

  function statusOptions(selected) {
    var options = [
      ["not_started", "Not started"],
      ["missing", "Missing"],
      ["unsigned", "Unsigned"],
      ["complete", "In the file"]
    ];
    return options.map(function (pair) {
      var sel = pair[0] === selected ? " selected" : "";
      return "<option value=\"" + pair[0] + "\"" + sel + ">" + pair[1] + "</option>";
    }).join("");
  }

  function chipsFor(job) {
    var html = "<span class=\"chips\">";
    html += "<span class=\"chip\">" + esc(job.daysInStage) + (job.daysInStage === 1 ? " day" : " days") + " in stage</span>";
    if (Logic.isAtRisk(job)) html += "<span class=\"chip chip-risk\">At risk</span>";
    if (Logic.packetCheck(job).length) html += "<span class=\"chip chip-packet\">Packet</span>";
    if (job.stage === "pto_granted") html += "<span class=\"chip chip-ok\">PTO</span>";
    html += "</span>";
    return html;
  }

  function jobButton(job) {
    var battery = job.battery ? " · " + esc(Logic.batteryLabel(job)) : "";
    return "<button type=\"button\" class=\"job-card" + (Logic.isAtRisk(job) ? " is-risk" : "") + "\" data-action=\"open-job\" data-id=\"" + esc(job.id) + "\">" +
      "<strong>" + esc(job.homeowner) + "</strong>" +
      "<small>" + esc(job.address) + "</small>" +
      "<small>" + esc(Logic.kw(job.systemKw)) + " kW" + battery + "</small>" +
      "<small>" + esc(job.ahj) + "</small>" +
      chipsFor(job) +
      "</button>";
  }

  function filteredJobs() {
    var q = ui.query.trim().toLowerCase();
    return state.jobs.filter(function (job) {
      if (ui.riskOnly && !Logic.isAtRisk(job)) return false;
      if (!q) return true;
      var hay = (job.homeowner + " " + job.address + " " + job.ahj + " " + job.utility).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function paintNav() {
    var links = document.querySelectorAll(".sidenav a[data-view]");
    for (var i = 0; i < links.length; i += 1) {
      if (links[i].getAttribute("data-view") === ui.view) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    }
    var drafts = document.getElementById("count-drafts");
    var inbox = document.getElementById("count-inbox");
    if (drafts) {
      drafts.textContent = String(pendingDrafts().length);
      drafts.setAttribute("aria-label", pendingDrafts().length + " drafts waiting");
    }
    if (inbox) {
      inbox.textContent = String(unfiled().length);
      inbox.setAttribute("aria-label", unfiled().length + " crew drops to file");
    }
  }

  function dashboardHtml() {
    var stats = Logic.kpis(state.jobs);
    var avgText = stats.avg == null ? "—" : stats.avg.toFixed(1);
    var grantedBits = stats.granted.map(function (job) {
      return job.daysToPto + " days (" + job.homeowner + ")";
    });
    var avgDetail = stats.granted.length
      ? "Mean of " + humanList(grantedBits) + "."
      : "No sample job has Permission to Operate yet.";
    var bars = Logic.STAGES.map(function (stage, index) {
      var count = stats.stageCounts[stage.id] || 0;
      var width = state.jobs.length ? (count / state.jobs.length) * 100 : 0;
      var hue = 28 + index * 18;
      return "<span style=\"width:" + width + "%;background:hsl(" + hue + " 45% 38%)\"></span>";
    }).join("");
    var counts = Logic.STAGES.map(function (stage) {
      return "<li><span>" + esc(stage.label) + "</span><strong>" + esc(stats.stageCounts[stage.id] || 0) + "</strong></li>";
    }).join("");
    var risks = stats.atRisk.map(function (job) {
      var reasons = Logic.riskReasons(job);
      return "<li><button type=\"button\" data-action=\"open-job\" data-id=\"" + esc(job.id) + "\">" +
        "<strong>" + esc(job.homeowner) + "</strong>" +
        "<span>" + esc(Logic.stageLabel(job.stage)) + " · " + esc(reasons[0] || "") + "</span>" +
        "</button></li>";
    }).join("");
    return "<h1 tabindex=\"-1\">Office pulse</h1>" +
      "<p class=\"view-intro\">Computed from the " + state.jobs.length + " sample jobs stored in this browser. Fix a packet and these numbers move. Sample thresholds are an office policy in the demo, not a published AHJ timeline.</p>" +
      "<section class=\"kpi-grid\" aria-label=\"Sample key numbers\">" +
        "<article class=\"kpi\"><p>Avg days to PTO</p><strong>" + esc(avgText) + "</strong><p>" + esc(avgDetail) + "</p></article>" +
        "<article class=\"kpi\"><p>Jobs at risk</p><strong>" + stats.atRisk.length + "</strong><p>Past the sample days-in-stage limit, or a blocking packet issue.</p></article>" +
        "<article class=\"kpi\"><p>Packets needing fixes</p><strong>" + stats.packetFixes.length + "</strong><p>Missing, unsigned, or inconsistent items due at the current stage.</p></article>" +
        "<article class=\"kpi\"><p>Active jobs</p><strong>" + stats.active.length + "</strong><p>Not yet granted Permission to Operate.</p></article>" +
      "</section>" +
      "<section class=\"panel\"><h2>Jobs by stage</h2><ul class=\"stage-counts\">" + counts + "</ul>" +
        "<div class=\"bar\" aria-hidden=\"true\">" + bars + "</div></section>" +
      "<section class=\"panel\"><h2>At risk right now</h2>" +
        (risks ? "<ul class=\"risk-list\">" + risks + "</ul>" : "<p class=\"empty\">No sample job is past a threshold or holding a blocking packet issue.</p>") +
      "</section>" +
      "<section class=\"panel\"><h2>Sample days-in-stage thresholds</h2><ul class=\"stage-counts\">" +
        Logic.STAGES.filter(function (stage) { return Logic.STAGE_LIMITS[stage.id]; }).map(function (stage) {
          return "<li><span>" + esc(stage.label) + "</span><strong>" + Logic.STAGE_LIMITS[stage.id] + "d</strong></li>";
        }).join("") +
      "</ul><p class=\"muted\">A job is also at risk when packet check finds an item due at its current stage.</p></section>";
  }

  function pipelineHtml() {
    return "<h1 tabindex=\"-1\">Pipeline</h1>" +
      "<p class=\"view-intro\">Twelve fictional jobs for Hearthline Solar. Days in stage and packet flags are calculated from the job file.</p>" +
      "<div class=\"toolbar\">" +
        "<label for=\"job-search\">Search jobs<input id=\"job-search\" type=\"search\" autocomplete=\"off\" value=\"" + esc(ui.query) + "\" placeholder=\"Homeowner, address, AHJ, utility\"></label>" +
        "<label class=\"checkline\"><input id=\"risk-only\" type=\"checkbox\"" + (ui.riskOnly ? " checked" : "") + "> At risk only</label>" +
      "</div>" +
      "<p class=\"board-meta\" id=\"board-meta\"></p>" +
      "<div class=\"board\" id=\"board\"></div>";
  }

  function paintBoard() {
    var board = document.getElementById("board");
    var meta = document.getElementById("board-meta");
    if (!board) return;
    var jobs = filteredJobs();
    if (meta) {
      meta.textContent = jobs.length + " of " + state.jobs.length + " sample jobs. Scroll sideways for later stages.";
    }
    board.innerHTML = Logic.STAGES.map(function (stage) {
      var inStage = jobs.filter(function (job) { return job.stage === stage.id; });
      inStage.sort(function (a, b) { return b.daysInStage - a.daysInStage; });
      var cards = inStage.map(function (job) { return "<li>" + jobButton(job) + "</li>"; }).join("");
      return "<section class=\"column\" aria-label=\"" + esc(stage.label) + "\">" +
        "<header><h2>" + esc(stage.label) + "</h2><span class=\"chip\">" + inStage.length + "</span></header>" +
        "<ol>" + (cards || "<li><p class=\"empty\">No jobs</p></li>") + "</ol></section>";
    }).join("");
  }

  function draftsHtml() {
    var filters = ["pending", "approved", "discarded", "all"];
    var labels = { pending: "Pending", approved: "Approved", discarded: "Discarded", all: "All" };
    var buttons = filters.map(function (key) {
      var pressed = ui.draftFilter === key ? "true" : "false";
      return "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"draft-filter\" data-filter=\"" + key + "\" aria-pressed=\"" + pressed + "\">" + labels[key] + "</button>";
    }).join("");
    var visible = state.drafts.filter(function (draft) {
      return ui.draftFilter === "all" ? true : draft.status === ui.draftFilter;
    });
    var cards = visible.map(function (draft) {
      var job = getJob(draft.jobId);
      if (!job) return "";
      var meta = Logic.audience(job);
      var toLine = draft.kind === "homeowner"
        ? "Homeowner · " + job.homeowner
        : meta.kind + " · " + meta.who;
      var body = draftBody(draft, job);
      var editing = ui.editingDraftId === draft.id;
      var editor = editing
        ? "<label for=\"draft-editor\">Draft text<textarea id=\"draft-editor\">" + esc(body) + "</textarea></label>" +
          "<div class=\"row-actions\"><button type=\"button\" class=\"btn btn-navy btn-small\" data-action=\"save-edit\" data-id=\"" + esc(draft.id) + "\">Save edit</button>" +
          "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"cancel-edit\">Cancel</button></div>"
        : "<div class=\"draft-body\">" + esc(body) + "</div>" +
          "<div class=\"row-actions\">" +
            "<button type=\"button\" class=\"btn btn-navy btn-small\" data-action=\"approve\" data-id=\"" + esc(draft.id) + "\">Approve</button>" +
            "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"edit\" data-id=\"" + esc(draft.id) + "\">Edit</button>" +
            (draft.status === "discarded"
              ? "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"restore\" data-id=\"" + esc(draft.id) + "\">Restore</button>"
              : "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"discard\" data-id=\"" + esc(draft.id) + "\">Discard</button>") +
            "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"open-job\" data-id=\"" + esc(job.id) + "\">Open job</button>" +
          "</div>";
      var stamp = "";
      if (draft.status === "approved") {
        stamp = "<p class=\"approved-note\">Approved on this device" + (draft.approvedAt ? " · " + esc(formatWhen(draft.approvedAt)) : "") + ". Nothing was sent.</p>";
      } else if (draft.status === "discarded") {
        stamp = "<p class=\"muted\">Discarded on this device. Nothing was sent.</p>";
      }
      return "<article class=\"draft\"><header><div><p class=\"chip chip-stage\">" + esc(toLine) + "</p><h2>" + esc(Logic.subjectFor(job, draft.kind)) + "</h2><p class=\"muted\">" + esc(job.address) + " · " + esc(Logic.stageLabel(job.stage)) + "</p></div></header>" +
        editor + stamp + "</article>";
    }).join("");
    var empty = "<p class=\"empty\">No drafts in this filter. Pending drafts are the ones waiting for a person.</p>";
    return "<h1 tabindex=\"-1\">AI drafts</h1>" +
      "<p class=\"view-intro\">Simulated drafts written from the job file. Approve, edit, or discard. Approval stores a mark in this browser. Nothing is emailed or filed.</p>" +
      "<p class=\"warning-note\">A human approves every outbound message. This demo never sends one.</p>" +
      "<div class=\"filters\" role=\"group\" aria-label=\"Draft status\">" + buttons + "</div>" +
      "<div class=\"draft-list\">" + (cards || empty) + "</div>";
  }

  function playbooksHtml() {
    var cards = state.playbooks.map(function (book) {
      var jobs = state.jobs.filter(function (job) {
        return job.ahjId === book.id || job.utilityId === book.id;
      });
      var jobButtons = jobs.map(function (job) {
        return "<button type=\"button\" data-action=\"open-job\" data-id=\"" + esc(job.id) + "\">" + esc(job.homeowner) + "</button>";
      }).join("");
      var highlight = ui.highlightPlaybook === book.id ? " is-highlight" : "";
      return "<article class=\"play" + highlight + "\" id=\"pb-" + esc(book.id) + "\">" +
        "<header><div><p class=\"chip\">" + esc(book.sampleLabel) + "</p><h2>" + esc(book.name) + "</h2><p class=\"muted\">" + esc(book.kind) + " · " + esc(book.serves) + "</p></div></header>" +
        "<p><strong>Where the packet goes.</strong> " + esc(book.portal) + "</p>" +
        "<h3>Requirements in this sample</h3><ul>" + book.requirements.map(function (item) { return "<li>" + esc(item) + "</li>"; }).join("") + "</ul>" +
        "<h3>Common reasons a file comes back</h3><ul>" + book.rejections.map(function (item) { return "<li>" + esc(item) + "</li>"; }).join("") + "</ul>" +
        "<label for=\"note-" + esc(book.id) + "\">Office note, editable on this device<textarea id=\"note-" + esc(book.id) + "\" data-playbook-note=\"" + esc(book.id) + "\">" + esc(book.note) + "</textarea></label>" +
        "<p class=\"save-state\" id=\"save-" + esc(book.id) + "\"></p>" +
        "<h3>Sample jobs</h3><div class=\"linked-jobs\">" + (jobButtons || "<span class=\"muted\">No sample job uses this desk.</span>") + "</div>" +
        "</article>";
    }).join("");
    return "<h1 tabindex=\"-1\">AHJ and utility playbook</h1>" +
      "<p class=\"view-intro\">Fictional jurisdictions, labeled sample. The notes are the kind of private database a shop keeps when the real process is not written down. Edits stay in this browser.</p>" +
      "<div class=\"play-list\">" + cards + "</div>";
  }

  function waveHtml() {
    var heights = [8, 16, 22, 12, 28, 18, 10, 24, 14, 20, 9, 26];
    return "<div class=\"wave\" aria-hidden=\"true\">" + heights.map(function (h) {
      return "<i style=\"height:" + h + "px\"></i>";
    }).join("") + "</div>";
  }

  function dropCard(item) {
    var job = item.jobId ? getJob(item.jobId) : null;
    var match = !item.jobId ? Logic.matchJob(item.text, state.jobs) : null;
    var visual = item.type === "photo" ? "<div class=\"thumb\" role=\"img\" aria-label=\"Simulated photo thumbnail\"></div>" : waveHtml();
    var filed = "";
    if (job) {
      filed = "<p class=\"chip chip-ok\">" + (item.filedBy === "ai" ? "Filed by AI" : "Filed by the office") + " · " + esc(job.homeowner) + "</p>";
    }
    var actions = "";
    if (!item.jobId) {
      var matchLine = match
        ? "AI match: " + match.homeowner + ", " + match.address
        : "AI match: none. The note does not name a sample homeowner or street.";
      var options = state.jobs.map(function (candidate) {
        return "<option value=\"" + esc(candidate.id) + "\">" + esc(candidate.homeowner) + "</option>";
      }).join("");
      actions = "<p>" + esc(matchLine) + "</p>" +
        "<div class=\"row-actions\"><button type=\"button\" class=\"btn btn-navy btn-small\" data-action=\"file-ai\" data-id=\"" + esc(item.id) + "\">File with AI</button></div>" +
        "<label>Or file to a job<select data-file-target=\"" + esc(item.id) + "\"><option value=\"\">Choose a job</option>" + options + "</select></label>" +
        "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"file-manual\" data-id=\"" + esc(item.id) + "\">File to selected job</button>";
    } else {
      actions = "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"open-job\" data-id=\"" + esc(job.id) + "\">Open job</button>";
    }
    return "<article class=\"drop\">" + visual +
      "<header><div><p class=\"chip\">" + (item.type === "photo" ? "Photo note" : "Voice note") + " · simulated</p><h2>" + esc(item.author) + "</h2><p class=\"muted\">" + esc(item.role) + " · " + esc(item.when) + "</p></div>" + filed + "</header>" +
      "<p>" + esc(item.text) + "</p>" + actions + "</article>";
  }

  function inboxHtml() {
    var openItems = state.inbox.filter(function (item) { return !item.jobId; });
    var filed = state.inbox.filter(function (item) { return item.jobId; });
    return "<h1 tabindex=\"-1\">Crew inbox</h1>" +
      "<p class=\"view-intro\">Simulated photo and voice notes. File with AI matches a last name or a street in the note to a sample job. A person can file it by hand when the note has no address.</p>" +
      "<section class=\"panel\" style=\"margin-top:0\"><h2>Needs filing</h2><div class=\"inbox-list\">" +
        (openItems.map(dropCard).join("") || "<p class=\"empty\">The inbox is clear.</p>") +
      "</div></section>" +
      "<section class=\"panel\"><h2>Filed to a job</h2><div class=\"inbox-list\">" +
        (filed.map(dropCard).join("") || "<p class=\"empty\">Nothing filed yet.</p>") +
      "</div></section>";
  }

  function paintMain() {
    var main = document.getElementById("main");
    var html = "";
    if (ui.view === "dashboard") html = dashboardHtml();
    else if (ui.view === "drafts") html = draftsHtml();
    else if (ui.view === "playbooks") html = playbooksHtml();
    else if (ui.view === "inbox") html = inboxHtml();
    else html = pipelineHtml();
    main.innerHTML = html;
    if (ui.view === "pipeline") paintBoard();
    if (ui.view === "playbooks" && ui.scrollPlaybook && ui.highlightPlaybook) {
      var card = document.getElementById("pb-" + ui.highlightPlaybook);
      if (card && card.scrollIntoView) card.scrollIntoView({ block: "center" });
      ui.scrollPlaybook = false;
    }
  }

  function drawerHtml(job) {
    var issues = Logic.packetCheck(job);
    var reasons = Logic.riskReasons(job);
    var facts = [
      ["Address", job.address],
      ["System size", Logic.kw(job.systemKw) + " kW"],
      ["Inverter on the job file", job.inverter],
      ["Battery", job.battery ? Logic.batteryLabel(job) : "No battery"],
      ["AHJ", job.ahj + " (sample)"],
      ["Utility", job.utility + " (sample)"],
      ["Stage", Logic.stageLabel(job.stage)],
      ["Days in stage", String(job.daysInStage)],
      ["Roof", roofLabel(job.roof)],
      ["Crew", job.crew]
    ];
    if (typeof job.daysToPto === "number") facts.push(["Days from contract to PTO", String(job.daysToPto)]);
    var factHtml = "<dl class=\"facts\">" + facts.map(function (pair) {
      return "<div><dt>" + esc(pair[0]) + "</dt><dd>" + esc(pair[1]) + "</dd></div>";
    }).join("") + "</dl>";
    var docs = job.documents.map(function (doc) {
      var phase = Logic.docPhase(doc, job);
      var fields = "";
      if (phase !== "na") {
        fields += "<label>Status<select id=\"" + esc(job.id + "-" + doc.id + "-status") + "\" data-doc-status data-job=\"" + esc(job.id) + "\" data-doc=\"" + esc(doc.id) + "\">" + statusOptions(doc.status) + "</select></label>";
      }
      if (doc.id === "sld" || doc.id === "spec") {
        fields += "<label>Inverter model on this document<input id=\"" + esc(job.id + "-" + doc.id + "-inv") + "\" data-doc-field=\"inverterModel\" data-job=\"" + esc(job.id) + "\" data-doc=\"" + esc(doc.id) + "\" value=\"" + esc(doc.inverterModel || "") + "\"></label>";
        fields += "<label>Battery model on this document<input id=\"" + esc(job.id + "-" + doc.id + "-bat") + "\" data-doc-field=\"batteryModel\" data-job=\"" + esc(job.id) + "\" data-doc=\"" + esc(doc.id) + "\" value=\"" + esc(doc.batteryModel || "") + "\"></label>";
      }
      if (doc.id === "ix") {
        var kwValue = typeof doc.systemKw === "number" ? Logic.kw(doc.systemKw) : "";
        fields += "<label>Kilowatts written on the application<input id=\"" + esc(job.id + "-ix-kw") + "\" data-doc-field=\"systemKw\" data-job=\"" + esc(job.id) + "\" data-doc=\"ix\" inputmode=\"decimal\" value=\"" + esc(kwValue) + "\"></label>";
      }
      var na = phase === "na" ? "<p class=\"muted\">Not required for this roof.</p>" : "";
      return "<li class=\"doc\"><div class=\"doc-top\"><h3>" + esc(doc.name) + "</h3><span class=\"chip\">" + esc(phaseLabel(phase)) + "</span></div>" + na + fields + "</li>";
    }).join("");
    var issueBlock;
    if (job.stage === "signed") {
      issueBlock = "<p class=\"clear-box\">Packet check starts at Design, before anything is submitted. Nothing is due yet.</p>";
    } else if (!issues.length) {
      issueBlock = "<p class=\"clear-box\">Packet check is clear for the items due at this stage.</p>";
    } else {
      issueBlock = "<ul class=\"issues\">" + issues.map(function (issue) {
        return "<li><strong>" + esc(issue.title) + "</strong>" + esc(issue.message) + "</li>";
      }).join("") + "</ul>";
    }
    var checked = job.lastPacketCheck ? "Last explicit check: " + formatWhen(job.lastPacketCheck) + "." : "Results below stay in sync with the checklist.";
    var reasonBlock = reasons.length
      ? "<p><strong>Why this job is at risk.</strong> " + esc(reasons.join(" ")) + "</p>"
      : "<p>This job is inside the sample time threshold, and packet check has no blocking item.</p>";
    var timeline = (job.timeline || []).map(function (event) {
      return "<li><strong>" + esc(event.label) + "</strong><span class=\"muted\">" + esc(event.when) + "</span><p>" + esc(event.detail) + "</p></li>";
    }).join("");
    var drops = state.inbox.filter(function (item) { return item.jobId === job.id; });
    var dropHtml = drops.length
      ? drops.map(function (item) {
          return "<article class=\"drop\"><p class=\"chip\">" + (item.type === "photo" ? "Photo note" : "Voice note") + (item.filedBy === "ai" ? " · Filed by AI" : "") + "</p><p><strong>" + esc(item.author) + "</strong> · " + esc(item.when) + "</p><p>" + esc(item.text) + "</p></article>";
        }).join("")
      : "<p class=\"empty\">No crew drops filed to this job yet.</p>";
    var drafts = state.drafts.filter(function (draft) { return draft.jobId === job.id; });
    var draftHtml = drafts.map(function (draft) {
      var label = draft.kind === "homeowner" ? "Homeowner status" : "AHJ / utility follow-up";
      return "<article class=\"draft\"><p><strong>" + esc(label) + "</strong></p><p class=\"chip\">" + esc(draft.status) + "</p><div class=\"draft-body\">" + esc(draftBody(draft, job)) + "</div>" +
        "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"go-drafts\" data-id=\"" + esc(draft.id) + "\">Review in drafts</button></article>";
    }).join("");
    return "<div class=\"drawer-layer\">" +
      "<button type=\"button\" class=\"backdrop\" data-action=\"close-drawer\" aria-label=\"Close job details\"></button>" +
      "<aside class=\"drawer\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"drawer-title\">" +
        "<div class=\"drawer-top\"><div><p class=\"chip chip-stage\">Sample job</p><h2 id=\"drawer-title\" tabindex=\"-1\">" + esc(job.homeowner) + "</h2></div>" +
        "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"close-drawer\">Close</button></div>" +
        chipsFor(job) +
        factHtml +
        reasonBlock +
        "<p><button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"open-playbook\" data-id=\"" + esc(job.ahjId) + "\">Open " + esc(job.ahj) + " playbook</button> " +
        "<button type=\"button\" class=\"btn btn-line btn-small\" data-action=\"open-playbook\" data-id=\"" + esc(job.utilityId) + "\">Open utility playbook</button></p>" +
        "<section><h3>Document checklist</h3><ul class=\"doc-list\">" + docs + "</ul></section>" +
        "<section><h3>Packet check</h3>" + issueBlock +
          "<p class=\"muted\">" + esc(checked) + "</p>" +
          "<button type=\"button\" class=\"btn btn-navy\" id=\"run-check\" data-action=\"run-check\" data-id=\"" + esc(job.id) + "\">Run packet check</button></section>" +
        "<section><h3>Sample timeline</h3><ol class=\"timeline\">" + timeline + "</ol></section>" +
        "<section><h3>Crew notes filed here</h3>" + dropHtml + "</section>" +
        "<section><h3>Drafts from this file</h3>" + draftHtml + "</section>" +
      "</aside></div>";
  }

  function paintDrawer() {
    var root = document.getElementById("drawer-root");
    var job = ui.jobId ? getJob(ui.jobId) : null;
    if (!job) {
      ui.jobId = null;
      root.innerHTML = "";
      document.body.classList.remove("drawer-open");
      return;
    }
    root.innerHTML = drawerHtml(job);
    document.body.classList.add("drawer-open");
  }

  function render() {
    var viewChanged = ui.renderedView !== ui.view;
    ui.renderedView = ui.view;
    if (ui.view !== "playbooks") ui.highlightPlaybook = null;
    paintNav();
    paintMain();
    paintDrawer();
    var shell = document.querySelector(".app-shell");
    if (shell) shell.inert = Boolean(ui.jobId && getJob(ui.jobId));
    var focusTarget = null;
    if (ui.focusSelector) {
      focusTarget = document.querySelector(ui.focusSelector);
      ui.focusSelector = "";
    } else if (ui.jobId && !ui.hadJob) {
      focusTarget = document.getElementById("drawer-title");
    } else if (!ui.jobId && ui.hadJob) {
      focusTarget = document.querySelector("#main h1");
    } else if (viewChanged) {
      focusTarget = document.querySelector("#main h1");
    }
    ui.hadJob = Boolean(ui.jobId);
    if (focusTarget && focusTarget.focus) focusTarget.focus();
  }

  var toastTimer = 0;
  function announce(message) {
    var toast = document.getElementById("toast");
    var live = document.getElementById("live");
    if (toast) {
      toast.textContent = message;
      toast.classList.add("is-on");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toast.classList.remove("is-on"); }, 4200);
    }
    if (live) live.textContent = message;
  }

  function readRoute() {
    var raw = (location.hash || "").replace(/^#/, "");
    var parts = raw.split("/").filter(Boolean);
    var views = { dashboard: 1, pipeline: 1, drafts: 1, playbooks: 1, inbox: 1 };
    if (!parts.length) return;
    if (parts[0] === "job") {
      ui.jobId = parts[1] || null;
      if (!getJob(ui.jobId)) ui.jobId = null;
      return;
    }
    if (views[parts[0]]) {
      ui.view = parts[0];
      ui.jobId = null;
      ui.editingDraftId = null;
    }
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function sync() {
    readRoute();
    render();
  }

  function findDoc(job, id) {
    for (var i = 0; i < job.documents.length; i += 1) {
      if (job.documents[i].id === id) return job.documents[i];
    }
    return null;
  }

  function onClick(event) {
    var button = event.target.closest("[data-action]");
    if (!button) return;
    var action = button.getAttribute("data-action");
    var id = button.getAttribute("data-id");
    if (action === "open-job") {
      go("#/job/" + id);
      return;
    }
    if (action === "close-drawer") {
      go("#/" + ui.view);
      return;
    }
    if (action === "run-check") {
      var job = getJob(id);
      if (!job) return;
      job.lastPacketCheck = new Date().toISOString();
      save();
      var count = Logic.packetCheck(job).length;
      ui.focusSelector = "#run-check";
      render();
      announce(count ? "Packet check found " + count + " item" + (count === 1 ? "" : "s") + ". Nothing was submitted." : "Packet check is clear for items due now. Nothing was submitted.");
      return;
    }
    if (action === "approve") {
      var draft = getDraft(id);
      var draftJob = draft && getJob(draft.jobId);
      if (!draft || !draftJob) return;
      draft.frozenBody = draft.bodyOverride || Logic.composeDraft(draftJob, draft.kind);
      draft.status = "approved";
      draft.approvedAt = new Date().toISOString();
      draft.discardedAt = null;
      save();
      render();
      announce("Marked approved on this device. Nothing was sent.");
      return;
    }
    if (action === "discard") {
      var discarded = getDraft(id);
      if (!discarded) return;
      discarded.status = "discarded";
      discarded.discardedAt = new Date().toISOString();
      discarded.frozenBody = null;
      save();
      render();
      announce("Draft discarded on this device. Nothing was sent.");
      return;
    }
    if (action === "restore") {
      var restored = getDraft(id);
      if (!restored) return;
      restored.status = "pending";
      restored.frozenBody = null;
      restored.approvedAt = null;
      save();
      render();
      announce("Draft restored to pending. Nothing was sent.");
      return;
    }
    if (action === "edit") {
      ui.editingDraftId = id;
      ui.focusSelector = "#draft-editor";
      render();
      return;
    }
    if (action === "cancel-edit") {
      ui.editingDraftId = null;
      render();
      return;
    }
    if (action === "save-edit") {
      var editor = document.getElementById("draft-editor");
      var editing = getDraft(id);
      if (!editor || !editing) return;
      var text = editor.value.trim();
      if (!text) {
        announce("Write the draft before saving it.");
        return;
      }
      editing.bodyOverride = editor.value;
      if (editing.status === "approved") {
        editing.status = "pending";
        editing.frozenBody = null;
        editing.approvedAt = null;
      }
      ui.editingDraftId = null;
      save();
      render();
      announce("Edits saved on this device. Approve again when the wording is final. Nothing was sent.");
      return;
    }
    if (action === "draft-filter") {
      ui.draftFilter = button.getAttribute("data-filter") || "pending";
      ui.editingDraftId = null;
      render();
      return;
    }
    if (action === "go-drafts") {
      ui.draftFilter = "all";
      go("#/drafts");
      return;
    }
    if (action === "open-playbook") {
      ui.highlightPlaybook = id;
      ui.scrollPlaybook = true;
      ui.view = "playbooks";
      go("#/playbooks");
      return;
    }
    if (action === "file-ai") {
      var item = null;
      for (var i = 0; i < state.inbox.length; i += 1) {
        if (state.inbox[i].id === id) item = state.inbox[i];
      }
      if (!item) return;
      var matched = Logic.matchJob(item.text, state.jobs);
      if (!matched) {
        announce("No job matched. Choose a job in the list.");
        return;
      }
      item.jobId = matched.id;
      item.filedBy = "ai";
      save();
      render();
      announce("Filed to " + matched.homeowner + ". Matched the name or the street in the note.");
      return;
    }
    if (action === "file-manual") {
      var select = document.querySelector("[data-file-target=\"" + id + "\"]");
      var manual = null;
      for (var n = 0; n < state.inbox.length; n += 1) {
        if (state.inbox[n].id === id) manual = state.inbox[n];
      }
      if (!manual || !select || !select.value) {
        announce("Choose a job first.");
        return;
      }
      var chosen = getJob(select.value);
      if (!chosen) return;
      manual.jobId = chosen.id;
      manual.filedBy = "manual";
      save();
      render();
      announce("Filed to " + chosen.homeowner + " by hand.");
      return;
    }
    if (action === "cancel-reset") {
      var dialog = document.getElementById("reset-dialog");
      if (dialog && dialog.close) dialog.close();
      return;
    }
    if (action === "confirm-reset") {
      doReset();
    }
  }

  function onChange(event) {
    var target = event.target;
    if (target.id === "risk-only") {
      ui.riskOnly = target.checked;
      paintBoard();
      return;
    }
    if (target.hasAttribute("data-doc-status")) {
      var job = getJob(target.getAttribute("data-job"));
      var doc = job && findDoc(job, target.getAttribute("data-doc"));
      if (!doc) return;
      doc.status = target.value;
      save();
      ui.focusSelector = "#" + target.id;
      render();
      var issues = Logic.packetCheck(job);
      announce(issues.length ? "Packet check now lists " + issues.length + " item" + (issues.length === 1 ? "" : "s") + "." : "Packet check is clear for items due now.");
      return;
    }
    if (target.hasAttribute("data-doc-field")) {
      var fieldJob = getJob(target.getAttribute("data-job"));
      var fieldDoc = fieldJob && findDoc(fieldJob, target.getAttribute("data-doc"));
      if (!fieldDoc) return;
      var field = target.getAttribute("data-doc-field");
      if (field === "systemKw") {
        var parsed = parseFloat(target.value);
        fieldDoc.systemKw = target.value.trim() === "" || !isFinite(parsed) ? null : parsed;
      } else {
        fieldDoc[field] = target.value.trim() ? target.value.trim() : null;
      }
      save();
      ui.focusSelector = "#" + target.id;
      render();
    }
  }

  function onInput(event) {
    var target = event.target;
    if (target.id === "job-search") {
      ui.query = target.value;
      paintBoard();
      return;
    }
    var noteId = target.getAttribute("data-playbook-note");
    if (!noteId) return;
    for (var i = 0; i < state.playbooks.length; i += 1) {
      if (state.playbooks[i].id === noteId) state.playbooks[i].note = target.value;
    }
    var ok = save();
    var status = document.getElementById("save-" + noteId);
    if (status) status.textContent = ok ? "Saved on this device" : "Could not save in this browser";
  }

  function doReset() {
    storageRemove(STORAGE_KEY);
    state = freshState();
    save();
    ui.query = "";
    ui.riskOnly = false;
    ui.draftFilter = "pending";
    ui.editingDraftId = null;
    ui.jobId = null;
    var dialog = document.getElementById("reset-dialog");
    if (dialog && dialog.close) dialog.close();
    go("#/" + (ui.view || "pipeline"));
    announce("Sample data restored on this device.");
  }

  document.body.addEventListener("click", onClick);
  document.body.addEventListener("change", onChange);
  document.body.addEventListener("input", onInput);
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    var dialog = document.getElementById("reset-dialog");
    if (dialog && dialog.open) return;
    if (ui.jobId) {
      event.preventDefault();
      go("#/" + ui.view);
    }
  });

  var resetOpen = document.getElementById("reset-open");
  if (resetOpen) {
    resetOpen.addEventListener("click", function () {
      var dialog = document.getElementById("reset-dialog");
      if (dialog && dialog.showModal) dialog.showModal();
      else if (window.confirm("Reset sample data?")) doReset();
    });
  }

  var shop = document.getElementById("shop-label");
  if (shop && SEED.shop) {
    shop.innerHTML = esc(SEED.shop.name) + " <span>" + esc(SEED.shop.detail) + "</span>";
  }

  window.addEventListener("hashchange", sync);
  if (!location.hash) location.hash = "#/pipeline";
  sync();
  save();
})();
