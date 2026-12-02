(function () {
  "use strict";

  var STAGE_ORDER = [
    "signed",
    "design",
    "permit_submitted",
    "permit_approved",
    "installed",
    "inspection",
    "interconnection_submitted",
    "pto_granted"
  ];

  function buildDocs(job, overrides) {
    var batteryModel = job.battery || null;
    var docs = [
      { id: "auth", name: "Customer authorization", requiredFrom: "design" },
      { id: "sld", name: "Single-line diagram", requiredFrom: "design", inverterModel: job.inverter, batteryModel: batteryModel },
      { id: "spec", name: "Equipment spec sheet", requiredFrom: "design", inverterModel: job.inverter, batteryModel: batteryModel },
      { id: "site", name: "Site plan", requiredFrom: "design" },
      { id: "structural", name: "Structural letter", requiredFrom: "design", onlyRoof: "tile" },
      { id: "photos", name: "As-built photos", requiredFrom: "installed" },
      { id: "ix", name: "Interconnection application", requiredFrom: "interconnection_submitted", systemKw: job.systemKw }
    ];
    var stageAt = STAGE_ORDER.indexOf(job.stage);
    docs.forEach(function (doc) {
      if (doc.onlyRoof && doc.onlyRoof !== job.roof) {
        doc.status = "not_required";
        return;
      }
      var due = stageAt >= STAGE_ORDER.indexOf(doc.requiredFrom);
      doc.status = due ? "complete" : "not_started";
      if (!due && doc.id === "ix") doc.systemKw = null;
    });
    (overrides || []).forEach(function (change) {
      var doc = null;
      for (var i = 0; i < docs.length; i += 1) {
        if (docs[i].id === change.id) doc = docs[i];
      }
      if (!doc) throw new Error("Unknown document " + change.id);
      Object.keys(change).forEach(function (key) {
        doc[key] = change[key];
      });
    });
    return docs;
  }

  function job(partial, overrides) {
    var record = {
      id: partial.id,
      homeowner: partial.homeowner,
      address: partial.address,
      systemKw: partial.systemKw,
      battery: partial.battery || null,
      batteryQty: partial.batteryQty || 1,
      inverter: partial.inverter,
      ahjId: partial.ahjId,
      ahj: partial.ahj,
      utilityId: partial.utilityId,
      utility: partial.utility,
      stage: partial.stage,
      daysInStage: partial.daysInStage,
      daysToPto: partial.daysToPto === undefined ? null : partial.daysToPto,
      roof: partial.roof,
      crew: partial.crew,
      timeline: partial.timeline,
      lastPacketCheck: null
    };
    if (!record.battery) record.batteryQty = 0;
    record.documents = buildDocs(record, overrides);
    return record;
  }

  var jobs = [
    job({
      id: "job-01",
      homeowner: "Maria Rivera",
      address: "418 Camellia Lane, Cedar Hollow",
      systemKw: 7.6,
      battery: "Tesla Powerwall 3",
      inverter: "SolarEdge SE7600H-US",
      ahjId: "ahj-cedar",
      ahj: "City of Cedar Hollow",
      utilityId: "util-northline",
      utility: "Northline Electric Cooperative",
      stage: "signed",
      daysInStage: 2,
      roof: "shingle",
      crew: "Unassigned",
      timeline: [
        { when: "2 days ago", label: "Contract signed", detail: "Homeowner signed the installation agreement. Design has not started." }
      ]
    }),
    job({
      id: "job-02",
      homeowner: "David Chen",
      address: "902 Larkspur Court, Cedar Hollow",
      systemKw: 9.2,
      battery: "Enphase IQ Battery 5P",
      inverter: "Enphase IQ8A",
      ahjId: "ahj-cedar",
      ahj: "City of Cedar Hollow",
      utilityId: "util-northline",
      utility: "Northline Electric Cooperative",
      stage: "design",
      daysInStage: 12,
      roof: "shingle",
      crew: "Sam Ibarra, design",
      timeline: [
        { when: "20 days ago", label: "Contract signed", detail: "Sale recorded a 9.2 kW system with an Enphase battery." },
        { when: "12 days ago", label: "Design opened", detail: "Spec sheet and site plan are in the file. The single-line diagram has not arrived from the engineer." }
      ]
    }, [
      { id: "sld", status: "missing", inverterModel: null, batteryModel: null }
    ]),
    job({
      id: "job-03",
      homeowner: "Priya Patel",
      address: "55 Redbird Road, Redbird County",
      systemKw: 6.4,
      battery: null,
      inverter: "SolarEdge SE7600H-US",
      ahjId: "ahj-redbird",
      ahj: "County of Redbird",
      utilityId: "util-northline",
      utility: "Northline Electric Cooperative",
      stage: "permit_submitted",
      daysInStage: 21,
      roof: "shingle",
      crew: "Office",
      timeline: [
        { when: "34 days ago", label: "Contract signed", detail: "PV-only system. No battery on the job file." },
        { when: "26 days ago", label: "Permit packet assembled", detail: "Packet check was clear on the day of submittal." },
        { when: "21 days ago", label: "Permit submitted", detail: "County of Redbird combined building and electrical counter. No status change since intake." }
      ]
    }),
    job({
      id: "job-04",
      homeowner: "Linh Nguyen",
      address: "12 Harbor Street, Marlowe",
      systemKw: 11.0,
      battery: "FranklinWH aPower",
      inverter: "SolarEdge SE10000H-US",
      ahjId: "ahj-marlowe",
      ahj: "Town of Marlowe",
      utilityId: "util-harbor",
      utility: "Harbor & Ridge Power",
      stage: "permit_approved",
      daysInStage: 3,
      roof: "tile",
      crew: "Amina Shah crew, scheduled",
      timeline: [
        { when: "24 days ago", label: "Contract signed", detail: "Tile roof. Structural letter was part of the permit set." },
        { when: "9 days ago", label: "Permit submitted", detail: "Town of Marlowe accepted a single PDF." },
        { when: "3 days ago", label: "Permit approved", detail: "Install is scheduled. The system stays off." }
      ]
    }),
    job({
      id: "job-05",
      homeowner: "Ade Okonkwo",
      address: "770 Northline Avenue, Cedar Hollow",
      systemKw: 8.1,
      battery: "Tesla Powerwall 3",
      inverter: "SolarEdge SE7600H-US",
      ahjId: "ahj-cedar",
      ahj: "City of Cedar Hollow",
      utilityId: "util-northline",
      utility: "Northline Electric Cooperative",
      stage: "installed",
      daysInStage: 8,
      roof: "shingle",
      crew: "Luis Ortega",
      timeline: [
        { when: "29 days ago", label: "Contract signed", detail: "Powerwall backup. Cedar Hollow permit." },
        { when: "8 days ago", label: "Installation complete", detail: "Array and battery are mounted. As-built photos are not in the packet yet, so inspection has not been requested." }
      ]
    }, [
      { id: "photos", status: "missing" }
    ]),
    job({
      id: "job-06",
      homeowner: "Elena Alvarez",
      address: "33 Marlowe Terrace, Marlowe",
      systemKw: 5.8,
      battery: null,
      inverter: "Enphase IQ8A",
      ahjId: "ahj-marlowe",
      ahj: "Town of Marlowe",
      utilityId: "util-harbor",
      utility: "Harbor & Ridge Power",
      stage: "inspection",
      daysInStage: 2,
      roof: "shingle",
      crew: "Luis Ortega",
      timeline: [
        { when: "22 days ago", label: "Contract signed", detail: "Small PV-only system on a composition roof." },
        { when: "6 days ago", label: "Installed", detail: "As-built photos filed the same afternoon." },
        { when: "2 days ago", label: "Inspection requested", detail: "Waiting on the Town of Marlowe inspector." }
      ]
    }),
    job({
      id: "job-07",
      homeowner: "James Brooks",
      address: "1400 Ridge Road, Redbird County",
      systemKw: 10.4,
      battery: "Tesla Powerwall 3",
      inverter: "SolarEdge SE7600H-US",
      ahjId: "ahj-redbird",
      ahj: "County of Redbird",
      utilityId: "util-harbor",
      utility: "Harbor & Ridge Power",
      stage: "interconnection_submitted",
      daysInStage: 18,
      roof: "shingle",
      crew: "Amina Shah",
      timeline: [
        { when: "47 days ago", label: "Contract signed", detail: "Sales proposal listed a SolarEdge SE7600H-US." },
        { when: "31 days ago", label: "Permit approved", detail: "County of Redbird approved the building and electrical set." },
        { when: "20 days ago", label: "Inspection passed", detail: "Field nameplate photo later read SE10000H-US." },
        { when: "18 days ago", label: "Interconnection submitted", detail: "Harbor & Ridge Power application is in queue. Authorization is still unsigned, and the one-line does not match the spec sheet." }
      ]
    }, [
      { id: "auth", status: "unsigned" },
      { id: "sld", inverterModel: "SolarEdge SE10000H-US" }
    ]),
    job({
      id: "job-08",
      homeowner: "Soo-jin Kim",
      address: "8 Camellia Court, Cedar Hollow",
      systemKw: 7.2,
      battery: "Enphase IQ Battery 5P",
      inverter: "Enphase IQ8A",
      ahjId: "ahj-cedar",
      ahj: "City of Cedar Hollow",
      utilityId: "util-northline",
      utility: "Northline Electric Cooperative",
      stage: "pto_granted",
      daysInStage: 5,
      daysToPto: 49,
      roof: "shingle",
      crew: "Closed",
      timeline: [
        { when: "54 days ago", label: "Contract signed", detail: "Clean packet. No resubmittal." },
        { when: "5 days ago", label: "PTO granted", detail: "Northline Electric Cooperative granted Permission to Operate. Contract to PTO was 49 days in this sample file." }
      ]
    }),
    job({
      id: "job-09",
      homeowner: "Rafael Santos",
      address: "610 Cedar Street, Marlowe",
      systemKw: 13.5,
      battery: "Tesla Powerwall 3",
      batteryQty: 2,
      inverter: "SolarEdge SE10000H-US",
      ahjId: "ahj-marlowe",
      ahj: "Town of Marlowe",
      utilityId: "util-harbor",
      utility: "Harbor & Ridge Power",
      stage: "design",
      daysInStage: 5,
      roof: "tile",
      crew: "Sam Ibarra, design",
      timeline: [
        { when: "9 days ago", label: "Contract signed", detail: "Two Powerwall units on a tile roof." },
        { when: "5 days ago", label: "Design in progress", detail: "The one-line lists the batteries. The spec sheet page for the battery was never attached." }
      ]
    }, [
      { id: "spec", batteryModel: null }
    ]),
    job({
      id: "job-10",
      homeowner: "Helen Whitaker",
      address: "4 South Dock, Marlowe",
      systemKw: 6.0,
      battery: null,
      inverter: "Enphase IQ8A",
      ahjId: "ahj-marlowe",
      ahj: "Town of Marlowe",
      utilityId: "util-harbor",
      utility: "Harbor & Ridge Power",
      stage: "permit_submitted",
      daysInStage: 6,
      roof: "tile",
      crew: "Office",
      timeline: [
        { when: "16 days ago", label: "Contract signed", detail: "Tile roof. Structural letter is in the packet." },
        { when: "6 days ago", label: "Permit submitted", detail: "Town of Marlowe Permit Window, sample portal. Inside the sample time threshold." }
      ]
    }),
    job({
      id: "job-11",
      homeowner: "Anika Gupta",
      address: "88 Electric Avenue, Cedar Hollow",
      systemKw: 9.6,
      battery: "FranklinWH aPower",
      inverter: "SolarEdge SE10000H-US",
      ahjId: "ahj-cedar",
      ahj: "City of Cedar Hollow",
      utilityId: "util-northline",
      utility: "Northline Electric Cooperative",
      stage: "interconnection_submitted",
      daysInStage: 9,
      roof: "shingle",
      crew: "Amina Shah",
      timeline: [
        { when: "40 days ago", label: "Contract signed", detail: "Original proposal was 8.4 kW. A change order raised the job file to 9.6 kW." },
        { when: "9 days ago", label: "Interconnection submitted", detail: "The Northline application still shows 8.4 kW. Models on the one-line and the spec sheet match." }
      ]
    }, [
      { id: "ix", systemKw: 8.4 }
    ]),
    job({
      id: "job-12",
      homeowner: "Carlos Morales",
      address: "501 Palo Verde Drive, Redbird County",
      systemKw: 8.8,
      battery: "Tesla Powerwall 3",
      inverter: "SolarEdge SE7600H-US",
      ahjId: "ahj-redbird",
      ahj: "County of Redbird",
      utilityId: "util-northline",
      utility: "Northline Electric Cooperative",
      stage: "pto_granted",
      daysInStage: 12,
      daysToPto: 62,
      roof: "shingle",
      crew: "Closed",
      timeline: [
        { when: "74 days ago", label: "Contract signed", detail: "County permit plus Northline interconnection." },
        { when: "12 days ago", label: "PTO granted", detail: "Permission to Operate granted. Contract to PTO was 62 days in this sample file." }
      ]
    })
  ];

  var playbooks = [
    {
      id: "ahj-cedar",
      kind: "AHJ",
      sampleLabel: "Sample AHJ",
      name: "City of Cedar Hollow",
      serves: "Cedar Hollow city limits in this sample",
      portal: "Email one PDF to permits@cityofcedarhollow.example. This sample has no online status page, and the inbox is not real.",
      requirements: [
        "Single-line diagram on 11×17. The inverter model and any battery model must match the spec sheet word for word.",
        "Rapid-shutdown label readable from the array without moving a module.",
        "Composition shingle: a structural letter only when the permit includes a re-roof. Tile roofs in this shop’s notes always include one.",
        "Main breaker size written as a number, never TBD.",
        "Site plan with the array footprint and the service-point location."
      ],
      rejections: [
        "Inverter model on the one-line differs from the cut sheet.",
        "Missing rapid-shutdown callout.",
        "Packet split across several emails. The desk wants one PDF."
      ],
      note: "Sample office note: the reviewer our runner usually reaches is out on Thursday afternoons. If a clean packet has sat more than ten days, call the permit desk before resubmitting, because a resubmittal here has gone to the bottom."
    },
    {
      id: "ahj-marlowe",
      kind: "AHJ",
      sampleLabel: "Sample AHJ",
      name: "Town of Marlowe",
      serves: "Marlowe, including the harbor streets, in this sample",
      portal: "Marlowe Permit Window, a fictional web counter. This demo does not log in.",
      requirements: [
        "Energy storage needs a fire-setback sketch and a 3-foot pathway on the roof plan.",
        "Tile roofs need a structural letter signed by an engineer.",
        "Customer authorization can be wet-signed or a completed e-sign certificate. A typed name with no certificate comes back.",
        "Inverter on the one-line must match the spec sheet."
      ],
      rejections: [
        "Battery jobs with no pathway dimension.",
        "Spec sheet from a different inverter family than the drawing."
      ],
      note: "Sample office note: Marlowe reviews a battery job faster when the pathway sketch is page 2, not buried after the cut sheets. We keep a blank pathway page in the job file and fill dimensions from the crew photo."
    },
    {
      id: "ahj-redbird",
      kind: "AHJ",
      sampleLabel: "Sample AHJ",
      name: "County of Redbird",
      serves: "Unincorporated Redbird County in this sample",
      portal: "Combined building and electrical counter. No SolarAPP+ in this sample county. Paper sets are still accepted at the annex.",
      requirements: [
        "One packet for building and electrical. Split submittals are marked incomplete.",
        "Customer authorization has to be signed before intake will take the file.",
        "Equipment cut sheets for the inverter and the battery, when there is one.",
        "The cover page states the kilowatt size. “See attached” is not accepted."
      ],
      rejections: [
        "Unsigned authorization.",
        "Cover-page kilowatts that do not match the one-line."
      ],
      note: "Sample office note, not a published timeline: our runner’s log says a clean residential solar file here often sits several weeks, and an incomplete one is handed back instead of held in place. We do not submit Redbird on a Friday."
    },
    {
      id: "util-northline",
      kind: "Utility",
      sampleLabel: "Sample utility",
      name: "Northline Electric Cooperative",
      serves: "Cedar Hollow and parts of Redbird County in this sample",
      portal: "A PowerClerk-style interconnection portal. PTO Pilot is not connected to PowerClerk or to this utility. The sample is a checklist and a draft, not a login.",
      requirements: [
        "Export limit on the application matches the inverter nameplate.",
        "Customer authorization is signed.",
        "Meter swap is scheduled only after the packet is accepted.",
        "System size on the form matches the job file, including any change order.",
        "As-built photos of the inverter nameplate and the meter spot after inspection."
      ],
      rejections: [
        "Unsigned customer authorization. Those applications go back in the queue.",
        "Kilowatts left over from the sales proposal after a design change."
      ],
      note: "Sample office note: a status of “submitted” has stayed up while a document was quietly deficient. Our rule is to run packet check the morning we file, and to draft a follow-up if the status has not moved and the file is clear."
    },
    {
      id: "util-harbor",
      kind: "Utility",
      sampleLabel: "Sample utility",
      name: "Harbor & Ridge Power",
      serves: "Marlowe and the ridge roads in this sample",
      portal: "Separate interconnection form and net-metering form, both uploaded to a fictional applicant desk. Not a live integration.",
      requirements: [
        "Both forms, even for a small export system.",
        "Battery backup jobs need a one-line that shows the islanding device.",
        "Nameplate photo attached.",
        "Application kilowatts match the job file."
      ],
      rejections: [
        "One-line that omits the islanding device on a battery job.",
        "One of the two forms left unsigned."
      ],
      note: "Sample office note: change orders die here when the sales size stays on the application. Packet check compares the form’s kilowatts to the job file before we call it submitted."
    }
  ];

  var inbox = [
    {
      id: "drop-01",
      type: "voice",
      author: "Luis Ortega",
      role: "Crew lead",
      when: "Today, 7:42 a.m.",
      text: "Luis at 770 Northline Avenue. Okonkwo roof is done, consumption CTs are in the main panel. Homeowner asked again when they can turn the system on. I told them not until we say so.",
      jobId: null,
      filedBy: null
    },
    {
      id: "drop-02",
      type: "photo",
      author: "Amina Shah",
      role: "Crew lead",
      when: "Today, 8:05 a.m.",
      text: "Photo note from James Brooks, 1400 Ridge Road. Nameplate close-up. The sticker in the photo reads SolarEdge SE10000H-US.",
      jobId: null,
      filedBy: null
    },
    {
      id: "drop-03",
      type: "voice",
      author: "Luis Ortega",
      role: "Crew lead",
      when: "Yesterday, 4:18 p.m.",
      text: "Helen Whitaker, 4 South Dock. Tile roof. Marlowe will want the structural letter in the packet before they review. Homeowner asked if inspection is next week. I said the permit is still in.",
      jobId: null,
      filedBy: null
    },
    {
      id: "drop-04",
      type: "voice",
      author: "Sam Ibarra",
      role: "Designer",
      when: "Yesterday, 11:20 a.m.",
      text: "On the David Chen design: the engineer has not sent the single-line. I pinged them again. Do not submit the Cedar Hollow permit yet.",
      jobId: "job-02",
      filedBy: "ai"
    },
    {
      id: "drop-05",
      type: "photo",
      author: "Luis Ortega",
      role: "Crew lead",
      when: "2 days ago",
      text: "Elena Alvarez inspection sticker is on the south elevation, left of the meter. Photo filed from the driveway.",
      jobId: "job-06",
      filedBy: "ai"
    },
    {
      id: "drop-06",
      type: "voice",
      author: "Jordan Hale",
      role: "Warehouse",
      when: "Today, 6:50 a.m.",
      text: "Jordan at the warehouse. Spare consumption CTs are on the van for tomorrow. No street address in this note.",
      jobId: null,
      filedBy: null
    }
  ];

  window.PTO_SEED = {
    shop: {
      name: "Hearthline Solar",
      detail: "Fictional 14-person residential shop"
    },
    jobs: jobs,
    playbooks: playbooks,
    inbox: inbox
  };
})();
