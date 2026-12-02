# PTO Pilot

PTO Pilot is an AI project-paperwork autopilot for small residential solar and battery installers. This repository is a static demo: a marketing site and a sample workspace that run in the browser with no build step and no backend.

## Pain point

After a homeowner signs, a residential solar and battery job still has to clear the local authority having jurisdiction (AHJ), an inspection, a utility interconnection application, a meter swap, and Permission to Operate (PTO). Incomplete paperwork sends applications back in the queue. A missing single-line diagram, equipment specs that do not match, or an unsigned customer authorization is enough. Each AHJ and each utility has its own rules, and many of those rules are not written down. Crews roll extra trucks. Homeowners keep calling to ask when they can turn the system on.

PTO Pilot keeps one job file per project, checks the packet before it is submitted, tracks every stage for that AHJ and utility, drafts the follow-up, and drafts the homeowner status update. A person approves every outbound message and every submission. Crews can drop a photo or a voice note, and it is filed to the right job.

## Target users

Small residential solar and battery installers, about 2 to 30 people. The buyer is the owner or the project coordinator who currently runs permits and interconnection from an inbox and a spreadsheet. Crew leads use it to leave a photo or a voice note from the driveway.

## Why it's fundable now

Installers are already paying for software that takes admin work off the people on the roof, and the permitting bottleneck is still a published national problem.

On December 1, 2026, Reonic raised more than €40 million in a Series B to put AI agents to work for the small firms that install solar panels, heat pumps, and batteries. More than 4,500 installation businesses run on its platform. [The Next Web](https://thenextweb.com/news/reonic-40m-series-b-ai-installers).

Soft costs have not fallen with the hardware. The National Renewable Energy Laboratory, now NLR, writes that permitting, inspection, and interconnection soft costs remain stubbornly high. Review and approval across 20,000 jurisdictions and 3,000 utilities can add weeks or months. The same page reports that SolarAPP+ reduced permit review from as many as 20 business days to 0, and that projects were installed 12 days faster than those going through a traditional permit review. [NREL/NLR permitting, inspection, and interconnection timelines](http://nrel.gov/solar/market-research-analysis/permitting-inspection-interconnection-timelines).

The rules that actually decide a file are often tribal knowledge. Permit Power’s January 2026 Maryland report quotes installers who say utility processes are “not written or documented anywhere… you just kind of have to build your own database.” The report also says permit approval in some jurisdictions averages well over two months, and it quotes an installer who puts Queen Anne’s County review times at 65 days on average. [Unleashing Maryland’s Residential Solar Market (PDF)](https://permitpower.org/wp-content/uploads/sites/35/2026/01/Unleashing-Marylands-Residential-Solar-Market-1.pdf).

Incomplete files are a known cause of delay, not a rounding error. Missing single-line diagrams, incorrect equipment specs, and unsigned forms send interconnection applications back in the queue. [Solar Equity Solutions](https://solarequitysolutions.com/guide/interconnection-delays/).

The same shape of company is being funded outside solar. Y Combinator’s Fall 2026 batch (F26) includes vertical AI agents that run paperwork-heavy workflows end to end. Covera, for insurance brokers, is one of those launches: it connects the agency management system, the inbox, and carrier portals so the work moves from the client’s email through to a quote. [Covera on Y Combinator](https://www.ycombinator.com/launches/XOr-covera-ai-agents-that-gets-insurance-brokers-to-quote-first-and-win-more-business).

## How to run

Open `index.html` in a browser (double-click the file, or use File → Open). No install and no build. The sample app is linked from the landing page at `app/index.html`.

The same files are meant to be served from the root of the `main` branch on GitHub Pages:

https://shelly6243346.github.io/ptopilot/

Paths are relative, so links between the landing page, the sample app, Privacy, and Terms work from disk and from that GitHub Pages URL.

An internet connection loads the Google Fonts stylesheet. If that request is blocked, the pages use fonts already on the device. The waitlist and any edits in the sample app are stored in the browser’s local storage. The app’s **Reset sample data** button restores the fictional jobs. Nothing is emailed, and nothing is submitted to an AHJ or a utility.

## Screenshots

![PTO Pilot landing page, with the hero, problem, features, example pricing, FAQ, and waitlist](docs/screenshot-landing.png)

![PTO Pilot sample app, pipeline of fictional jobs with the sample-data banner, days in stage, and at-risk flags](docs/screenshot-app.png)

## Next steps

- Connect to utility portals such as PowerClerk, and to AHJ inboxes, so a complete packet can be filed and its status read back. A person still approves the submission.
- WhatsApp intake, so a crew photo or voice note from the field files onto the job.
- E-sign for the customer authorization, so an unsigned form is fixed before the application goes in.
- CRM integrations, so the job file opens from the shop’s existing customer record.
