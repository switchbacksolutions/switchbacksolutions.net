import type { APIRoute } from 'astro';

export const GET: APIRoute = () => {
  const content = `---
title: "Trails — Technology for Trail Organizations"
description: "Technology built for trail organizations — TrakCount usage counters and websites designed for discovery and donor conversion."
url: "https://www.switchbacksolutions.net/trails"
---

# Technology Built for the Trails You Steward

Two products, one focus: helping land conservancies, mountain bike groups, and trail advocates do more with less.

## Products

### [TrakCount — Trail Counter](https://www.switchbacksolutions.net/trail-counter)

TrakCount by Switchback Solutions provides counts for grants and reporting on trails and in public spaces. On-device AI processes the camera view. In standard operation, only anonymous counts leave the device. Pilot/data-partner sites may retain images under a written privacy agreement solely to improve the model. People counting is ready today. Hiker, cyclist, and equestrian classification is in pilot testing with partners. The model is still training.

Features: Solar or wired power · Weatherproof field enclosure · LTE with cellular coverage · Web dashboard

### [Trail Websites](https://www.switchbacksolutions.net/trail-websites)

Websites where trail browsing is front and center — filterable, searchable, and mobile-friendly. Fundraising-first structure with membership and donation pathways built in from day one.

Features: Filterable trails · Fundraising-first · Staff-editable · Low hosting cost

## Get in Touch

Not sure which fits your needs? We're happy to have a no-pressure conversation about what technology could do for your organization.

[Get in Touch](https://www.switchbacksolutions.net/contact)
`;

  return new Response(content, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
};
