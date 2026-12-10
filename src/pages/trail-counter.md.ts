import type { APIRoute } from 'astro';

export const GET: APIRoute = () => {
  const content = `---
title: "TrakCount — Trail and Public Space Counts — by Switchback Solutions"
description: "TrakCount by Switchback Solutions counts people for grants and reporting on trails and in public spaces. On-device AI, anonymous counts, LTE, and solar or wired power."
url: "https://www.switchbacksolutions.net/trail-counter"
---

by Switchback Solutions

# TrakCount: Counts for the Places You Care For

Support grants, funding reports, and everyday decisions with counts from trails and public spaces. TrakCount processes camera views on the device. Only anonymous counts leave the device.

[Discuss Your Site](https://www.switchbacksolutions.net/contact)

## Where Do You Need Counts?

[Trail Organizations](#trail-organizations)

[Public Spaces](#public-spaces)

<a id="privacy"></a>

## Privacy: Only Anonymous Counts Leave the Device

Families, trail users, and visitors to public spaces need to understand what a camera-based counter does. TrakCount uses on-device AI to process the camera view and count people. Only anonymous counts leave the device.

<a id="trail-organizations"></a>

Trail Organizations

## Evidence for Grants and Trail Stewardship

Use trail counts to support grant applications and reporting, and to show land managers, municipalities, and tourism boards how trails are used. Compare use before and after a trail rebuild.

TrakCount is for trail coalitions, mountain biking and hiking advocacy groups, stewardship nonprofits, land trusts, and parks departments. Many depend on volunteers and grants, with monitoring budgets in the hundreds per year, not thousands. We start with the reporting needs and budget your organization has.

### Count Use Beyond Activity Apps

Strava estimates can give an incomplete picture of trail use. Counts at the trail add evidence beyond people who record an activity. Line/entry counting can also count laps on pump tracks and lappable flow trails.

Volume alone cannot tell you who uses a trail. Hiker, cyclist, and equestrian classification is **in pilot testing with partners**. The model is still training, not finished.

### Retrieve Data Without a Trip to the Counter

Retrieving data from a hidden counter with a laptop or dock can reveal its location. Manual downloads can also introduce errors and gaps. With cellular coverage, built-in LTE sends counts to a web dashboard in real time, so no field visits are needed to retrieve data. Maintenance visits can still be necessary.

When choosing a counter, consider what volume-only infrared sensors can answer, the trail-bed cuts needed for loops, the cost of classifiers, and visits for battery swaps. If a dashboard makes reporting difficult, counts alone do not solve the problem. TrakCount brings counts into a web dashboard for your team to use.

### Fit the Installation to the Trail

Mount TrakCount on a tree around 10 feet high, angled down past the trailhead. No trail-bed work is needed. The low-profile enclosure looks like generic field equipment. Choose a position that keeps it discreet while maintaining a clear camera view.

Solar power supports seasonal installs without mains power. The solar battery lasts a season or more. Wired power is also available.

<a id="public-spaces"></a>

Public Spaces

## Counts for Funders and Annual Reports

Show funders how people use your public space, support grant applications, and add evidence to annual reports. People counting is ready today, using our most mature model.

TrakCount serves cities and towns, parks and recreation teams, downtown associations, outdoor art and museum grounds, event venues, and community nonprofits.

Unstaffed outdoor grounds can be open 24/7, with no single entrance. Plazas, greens, parks, sculpture fields, and festival grounds need a different counting approach from building doors, gates, or field edges. Outdoor spaces and entrances use the same system and web dashboard.

### Choose the Metric Your Funder Needs

**Area occupancy:** An elevated camera reports how many people are present over time. This shows how a space is used throughout the day.

**Line/entry counting:** A camera at a door, gate, or field edge counts crossings for visit totals. Entry crossings are not deduplicated unique visitors. Repeat crossings count again.

Many sites use both. Occupancy and unique-visitor totals are different measures. We help you choose placement for the metric your funder requires and explain what the counts can answer.

### Plan for Everyday Use and Events

Use peak times and event turnout to plan staffing, programming, and maintenance. Replace hand tallies and manual attendance compiling with counts in the web dashboard.

Mount cameras under eaves or on existing posts and poles. Solar power works without mains power. Cameras can move from year to year as layouts and installations change.

<a id="available-now"></a>

TrakCount by Switchback Solutions

## Available Now

**On-device people counting**
AI counts people from the camera view on the device. Only anonymous counts leave the device.

**Built-in LTE**
Counts reach the web dashboard in real time. Cellular coverage is required.

**Over-the-air updates**
Device software can receive updates remotely.

**Solar or wired power**
The solar battery lasts a season or more. Use wired power where it suits the site.

**Weatherproof field enclosure**
Field tested, not certified.

**Compact installation**
The enclosure is about 4 × 4 × 2 inches.

<a id="counting-modes"></a>

## Three Counting Modes

**Trail counting** Count use along a trail. Hiker, cyclist, and equestrian classification is in pilot testing with partners.

**Line/entry counting** Count crossings at doors, gates, field edges, or pump track drop-ins. Repeat crossings count again.

**Area occupancy** Use an elevated camera to count how many people are present over time.

<a id="coming-next"></a>

## Coming Next — Not Available Yet

**For sites without cell coverage:** Bluetooth and phone-app download, with longer on-device storage, are coming. The current LTE service requires cellular coverage.

**On-site calibration:** A calibration routine is coming to help set up the counter at its location.

**Combined counts:** Combining counts across multiple cameras at one site is coming. A shared dashboard is available now, but it does not yet combine those counts.

<a id="community-partners"></a>

**Active Community Partners**
We work with active Community Partners, including one going live in January 2027. Their field experience helps guide TrakCount's development.

[Discuss Your Site](https://www.switchbacksolutions.net/contact)

## Let's Talk About Your Site

Tell us what you need to report, where you want to count, and what power and cellular coverage are available. We can discuss placement and the right counting mode.

[Get in Touch](https://www.switchbacksolutions.net/contact)
`;

  return new Response(content, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
};
