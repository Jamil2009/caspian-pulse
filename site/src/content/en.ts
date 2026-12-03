import type { HelpContent, MethodContent } from './types';

export const helpEn: HelpContent = {
  title: 'What we can do',
  lead: 'No single person can refill the Caspian. But people can keep it alive, keep themselves safe on a moving shore, and push for the decisions that matter. Here is what works, and what doesn’t.',
  why: {
    title: 'Why the sea is falling',
    points: [
      'About 80% of the Caspian’s water comes from one river, the Volga. Dams, reservoirs and irrigation upstream take more of it every decade.',
      'A warmer climate evaporates more water from the sea’s surface. A 2026 study puts this at roughly 40% of the loss.',
      'The Caspian has no outlet to the ocean, so every change in what flows in shows up directly in its level.',
    ],
    honest:
      'Honest note: saving water at home in Baku will not raise the sea. What changes its future are river-basin agreements between countries, climate policy and the regional plan for 2026–2036 under the Tehran Convention. That is why speaking up counts.',
  },
  groups: [
    {
      id: 'everyone',
      title: 'Everyone',
      intro: 'Things anyone can do this month.',
      tips: [
        {
          title: 'Join a beach clean-up',
          body: 'As the water leaves, rubbish that was underwater ends up on the new shore. Volunteer groups such as IDEA clean Caspian beaches every year, including Bilgah.',
        },
        {
          title: 'Never buy poached caviar or sturgeon',
          body: 'Caspian sturgeon are critically endangered. Buy only legally farmed caviar with an official CITES label, or none at all.',
        },
        {
          title: 'Report what you see',
          body: 'A dead or stranded seal, many dead fish, an oil slick: take a photo with the place and time and report it to the environment ministry. Do not touch seals.',
        },
        {
          title: 'Leave no plastic behind',
          body: 'Shallow water warms faster and holds less oxygen; plastic and waste make it worse for fish, birds and seals.',
        },
        {
          title: 'Share the map and speak up',
          body: 'Show your beach’s numbers to friends, teachers and local officials. Ask what your country is doing under the Tehran Convention. Public attention moves decisions.',
        },
        {
          title: 'Cut your carbon footprint',
          body: 'Warming drives evaporation. Walking, public transport and saving electricity are small steps, but they are the climate part of the solution.',
        },
      ],
    },
    {
      id: 'coast',
      title: 'If you live or holiday on the coast',
      intro: 'A falling sea changes the shore under your feet.',
      tips: [
        {
          title: 'Be careful on new seabed',
          body: 'Land that was underwater a few years ago can be soft mud, with old concrete, metal or pipes hidden in it. Don’t drive on it and keep children close.',
        },
        {
          title: 'Dry does not mean safe forever',
          body: 'Strong winds such as the khazri can push water far up a flat shore for hours, and the Caspian rose by more than 2 m between 1977 and 1995. Don’t build on new seabed just because it is dry today.',
        },
        {
          title: 'Check before you build or invest',
          body: 'A café, pier or water intake on the waterline today may be 40 m from the water by 2030. Look up your beach’s forecast on this site first.',
        },
        {
          title: 'Boats and fishing',
          body: 'Channels and small harbours get shallower every year. Check depths before going out, and expect slipways to need extending.',
        },
      ],
    },
    {
      id: 'community',
      title: 'Schools, municipalities and businesses',
      intro: 'Where planning makes the biggest difference.',
      tips: [
        {
          title: 'Plan with the forecast',
          body: 'Use the 2030 shoreline when placing beach facilities, water intakes and new piers, and prefer structures that can be moved or extended.',
        },
        {
          title: 'Protect wetlands and river mouths',
          body: 'Deltas like the Kura are nurseries for sturgeon and stopovers for birds. Keeping them wet and protected helps life in the sea survive a lower level.',
        },
        {
          title: 'Teach it',
          body: 'This site is free and works offline. A lesson that starts with “this is our beach in 1995” is remembered.',
        },
      ],
    },
  ],
  orgs: {
    title: 'Organisations you can join or follow',
    lead: 'Every link below was checked. Where an organisation takes volunteers, the button says so.',
    visit: 'Open',
    items: [
      {
        id: 'idea',
        where: 'Azerbaijan',
        what: 'Youth beach clean-ups on the Caspian coast, sturgeon protection and the Gizilagaj marine protected area.',
        action: 'Become a volunteer',
      },
      {
        id: 'savecaspian',
        where: 'Kazakhstan · regional',
        what: 'A citizens’ movement for the Caspian, started in 2024, with research, events and a petition.',
        action: 'Share your story',
      },
      {
        id: 'unv',
        where: 'Worldwide, online',
        what: 'Remote volunteering for UN and partner projects, including environment and climate.',
        action: 'Find a task',
      },
      {
        id: 'bluemarine',
        where: 'Azerbaijan, Turkmenistan, Kazakhstan',
        what: 'Saving Caspian sturgeon: the first marine protected area in the Caspian, a gill-net ban, releasing young fish.',
        action: 'Read about the project',
      },
      {
        id: 'tehran',
        where: 'All five Caspian countries',
        what: 'The only legally binding treaty protecting the Caspian, run with the UN Environment Programme.',
        action: 'Learn what is decided',
      },
      {
        id: 'kaspika',
        where: 'Kazakhstan',
        what: 'Rescue and research of the Caspian seal, an endangered species found nowhere else.',
        action: 'Learn about seals',
      },
    ],
  },
  sources: 'Sources',
};

export const methodEn: MethodContent = {
  title: 'How it works',
  lead: 'Free satellite pictures, a little physics and a lot of checking. Everything runs on open data and the code is public.',
  steps: [
    {
      title: '1. Pictures from space',
      body: 'Landsat satellites (NASA/USGS) have photographed the Caspian every 16 days since 1984, at 30 m per pixel; Sentinel-2 (ESA) since 2015, at 10 m. For every five-year point we take all clear summer pictures, 23 to 130 of them.',
    },
    {
      title: '2. Finding the water',
      body: 'Water swallows near-infrared light, land reflects it. The water index NDWI = (green − infrared) / (green + infrared) is high over water and low over land. Clouds are masked and the median of all pictures removes waves and wind.',
    },
    {
      title: '3. Drawing the coast',
      body: 'The shoreline is traced where the index changes fastest, between pixels. Lakes and ponds inland are dropped.',
    },
    {
      title: '4. Measuring every 100 m',
      body: 'Lines are cast across the coast every 100 m, as in the U.S. Geological Survey’s method (DSAS). On each, a straight-line fit gives the retreat rate and its error.',
    },
    {
      title: '5. Leaving out what isn’t a beach',
      body: 'Piers and ports come from OpenStreetMap. Walls and embankments are found by physics: if the sea fell by metres but the waterline barely moved, it is concrete. At Bilgah this was then confirmed on the ground.',
    },
    {
      title: '6. The 2030 forecast',
      body: 'On each line the model learns how many metres the shore moves for each metre the sea drops — the seabed slope in Δx = Δh / tan α. Sea-level scenarios for 2030 then give the future coast.',
    },
  ],
  checks: {
    title: 'How we know it is right',
    points: [
      'Nobody told the program the sea’s history, yet it found the peak around 1995 and the fall since.',
      'Physics agrees: a 2.4 m drop on a 2.5% seabed slope means about 96 m of retreat; we measured 93 m.',
      'Two independent satellites draw the same coast to within about 13–15 m.',
      'A half-pixel misplacement of Landsat pictures (15 m) was found on a seawall that cannot move, and fixed.',
    ],
  },
  limits: {
    title: 'Limits',
    points: [
      'A pixel is 10–30 m, so single years are uncertain by about one pixel; the long-term rate is much more precise.',
      'The forecast assumes the sea keeps falling at a chosen pace; it is a scenario, not a prophecy.',
      'A walk along the waterline with GPS on site is the next check.',
    ],
  },
};
