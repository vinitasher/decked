/* Starter path: photosynthesis. Format: see ../starter-library.js. */
export default {
  name: 'Photosynthesis',
  title: 'Photosynthesis',
  subject: 'Biology',
  summary: 'Photosynthesis is how plants, algae and some bacteria store the energy of light in sugar. At the end you can trace energy and atoms through both stages and predict what happens when conditions change.',
  concepts: [
    {
      id: 'photosynthesis-inputs-and-outputs', title: 'What goes in and what comes out', stage: 'foundation', prerequisites: [],
      summary: 'The overall reaction, and where a plant’s mass really comes from.',
      objectives: ['Name the inputs and outputs of photosynthesis', 'Explain where the mass of a plant comes from'],
      intro: 'A seed weighing a gram can become a tree weighing tonnes. This step asks what the tree is built from.',
      sections: [
        ['The overall reaction', 'Photosynthesis takes in carbon dioxide from the air and water, usually from the soil. Using energy from light, it rearranges their atoms into sugar and releases oxygen gas.\n\nIn short: 6 CO₂ + 6 H₂O + light → C₆H₁₂O₆ + 6 O₂. Light is not an ingredient that ends up in the sugar as matter. It supplies the energy that the reaction needs, and part of that energy stays stored in the chemical bonds of the products.', 'Put a sprig of pondweed in water under a lamp and bubbles form on it. The gas is rich in oxygen, one of the two products.'],
        ['Mass from thin air', 'Most of the dry mass of a plant is carbon and oxygen, built into sugar and then into materials such as cellulose. That carbon comes from carbon dioxide in the air, not from the soil.\n\nSoil still matters: it supplies water and small amounts of minerals such as nitrogen and magnesium. They are essential, but they are a small part of the dry mass.', 'In the 1600s Jan van Helmont grew a willow in a pot for five years. The tree gained about 74 kg, while the dried soil lost only about 60 g. He credited water; we now know that most of the dry mass came from carbon dioxide.']
      ],
      misconceptions: ['Plants do not get their mass from the soil. Most of their dry mass comes from carbon dioxide.', 'Light is not turned into matter. It provides energy, which ends up partly stored in chemical bonds.'],
      recap: 'Photosynthesis turns carbon dioxide and water into sugar and oxygen, using energy from light. The carbon that makes up most of a plant’s dry mass comes from the air.',
      questions: [
        [0, 'Which pair are the raw materials of photosynthesis?', 'Carbon dioxide and water', ['Oxygen and sugar', 'Oxygen and water', 'Sugar and carbon dioxide'], 'Carbon dioxide and water go in. Sugar and oxygen are what comes out.'],
        [0, 'Pondweed under a bright lamp gives off bubbles. Which gas is photosynthesis adding to them?', 'Oxygen', ['Carbon dioxide', 'Nitrogen', 'Hydrogen'], 'Oxygen is released as a product. Carbon dioxide is taken in, not given off, by photosynthesis.'],
        [0, 'What role does light play in the overall reaction?', 'It supplies the energy that drives the reaction', ['It supplies carbon atoms for the sugar', 'It is one of the products', 'It only warms the leaf'], 'Light brings energy, not atoms. The carbon atoms come from carbon dioxide.'],
        [1, 'Where does most of the carbon in a wooden table come from?', 'Carbon dioxide in the air', ['Minerals in the soil', 'Water taken up by the roots', 'Fertilizer added to the soil'], 'Trees build wood from the carbon in carbon dioxide. Soil minerals are only a small part of dry wood.'],
        [1, 'A tree grown in a pot gains 50 kg, but the dry soil loses only 50 g. What is the best explanation?', 'The tree was built mainly from carbon dioxide and water', ['The tree turned light directly into wood', 'The weighing of the soil must be wrong', 'The tree made new atoms as it grew'], 'Atoms are rearranged, never created, so the added mass must come from what the tree took in: mainly carbon dioxide and water.'],
        [1, 'Why do plants still need soil minerals if these add so little mass?', 'They are needed in small amounts for essential molecules such as chlorophyll', ['They are the plant’s source of energy', 'They supply the carbon used to make sugar', 'They are needed only for the weight of the roots'], 'Chlorophyll, for example, contains magnesium and nitrogen. Energy comes from light, and carbon from the air.']
      ]
    },
    {
      id: 'chloroplasts-and-energy-carriers', title: 'Chloroplasts and energy carriers', stage: 'foundation', prerequisites: ['photosynthesis-inputs-and-outputs'],
      summary: 'Where photosynthesis happens, and the two molecules that carry energy between its stages.',
      objectives: ['Match the thylakoids and the stroma to the stage each hosts', 'Explain what ATP and NADPH carry'],
      intro: 'You know what goes in and comes out. Now look at the place where it happens, and at how energy is passed around inside it.',
      sections: [
        ['Inside a chloroplast', 'In plants, photosynthesis happens in chloroplasts, small green compartments inside leaf cells. Each contains flattened sacs called thylakoids. Their membranes hold chlorophyll, the pigment that absorbs light.\n\nThe fluid around the thylakoids is the stroma. The two stages are split between these places: the light reactions run in the thylakoid membranes, and the Calvin cycle, which builds sugar, runs in the stroma.', 'Chlorophyll absorbs mostly red and blue light and reflects more of the green, which is why leaves look green.'],
        ['ATP and NADPH', 'Cells move energy in small, usable amounts. ATP is a molecule that releases energy when one of its phosphate groups is split off, which leaves ADP. ADP can be turned back into ATP when energy is available.\n\nNADPH carries high-energy electrons. It hands them to other molecules during building work and becomes NADP⁺, which can be loaded again. Both molecules are made by the light reactions and used up by the Calvin cycle.', 'Think of ATP as a charged battery and NADPH as a van delivering electrons. Both go back empty, as ADP and NADP⁺, to be filled again.']
      ],
      misconceptions: ['ATP is not a long-term energy store. Cells make and use it within moments, and plants store energy as sugar and starch.', 'Leaves are not green because they use green light best. They look green because they reflect more of it.'],
      recap: 'Light is captured in the thylakoid membranes, and sugar is built in the stroma. ATP carries energy and NADPH carries high-energy electrons from the first stage to the second.',
      questions: [
        [0, 'Where in the chloroplast is chlorophyll found?', 'In the thylakoid membranes', ['Dissolved in the stroma', 'In the outer membrane of the chloroplast', 'In the cell wall'], 'Chlorophyll sits in the thylakoid membranes, where it can absorb light. The stroma is the fluid around them.'],
        [0, 'A mutant plant has normal thylakoids, but an enzyme that works in its stroma is missing. Which process is hit directly?', 'Building sugar in the Calvin cycle', ['Absorbing light with chlorophyll', 'Splitting water', 'Releasing oxygen'], 'The Calvin cycle runs in the stroma. Absorbing light, splitting water and releasing oxygen belong to the light reactions in the thylakoids.'],
        [0, 'Why do most leaves look green?', 'Their chlorophyll reflects more green light than red or blue', ['Their chlorophyll absorbs green light most strongly', 'Oxygen inside the leaf is green', 'The stroma produces green light'], 'We see the light a leaf reflects. Chlorophyll absorbs mostly red and blue.'],
        [1, 'What does NADPH deliver to the Calvin cycle?', 'High-energy electrons', ['Carbon atoms', 'Light', 'Oxygen gas'], 'NADPH is an electron carrier. The carbon atoms come from carbon dioxide.'],
        [1, 'What happens when ATP provides energy for a reaction?', 'It loses a phosphate group and becomes ADP', ['It is destroyed and cannot be made again', 'It turns into sugar', 'It gains a phosphate group'], 'Splitting off a phosphate leaves ADP, which can be recharged to ATP. The molecule is reused, not lost.'],
        [1, 'A chloroplast has plenty of ATP but no NADPH. What is the Calvin cycle missing?', 'Electrons to turn the captured carbon into sugar', ['A source of light to absorb directly', 'Energy from phosphate bonds', 'Carbon dioxide'], 'ATP covers the phosphate energy, but only NADPH brings the high-energy electrons. The cycle does not absorb light itself.']
      ]
    },
    {
      id: 'light-reactions-of-photosynthesis', title: 'The light reactions', stage: 'core', prerequisites: ['chloroplasts-and-energy-carriers'],
      summary: 'How light energy becomes ATP and NADPH, and why oxygen is released.',
      objectives: ['Explain why water is split and oxygen released', 'Explain how a proton gradient makes ATP'],
      intro: 'ATP and NADPH have to come from somewhere. This step follows an electron from water to NADPH.',
      sections: [
        ['Electrons from water', 'When chlorophyll in a cluster called photosystem II absorbs light, it passes a high-energy electron to a neighboring molecule. The chlorophyll now lacks an electron and must get one back.\n\nIt takes replacements from water. Water is split into electrons, protons (H⁺) and oxygen, and the oxygen leaves as O₂. The electrons move along a chain of carriers, get a second boost from light at photosystem I, and end up on NADP⁺, making NADPH.', 'Give algae water marked with a heavy form of oxygen, and the heavy oxygen turns up in the O₂ they release. That shows that the gas comes from water, not from carbon dioxide.'],
        ['A dam made of protons', 'As electrons move along the chain, some of their energy is used to pump protons into the thylakoid. Splitting water adds more protons inside. The inside becomes crowded with protons compared with the stroma outside.\n\nProtons can flow back out through an enzyme called ATP synthase. Their flow turns part of it, and the motion drives the joining of ADP and phosphate into ATP. The gradient is the energy store that connects light to ATP.', 'A hydroelectric dam works in the same way: pumped-up water flows down through a turbine. If the membrane becomes leaky, protons escape without passing the enzyme, and ATP production falls although light is still absorbed.']
      ],
      misconceptions: ['The oxygen that plants release comes from water, not from carbon dioxide.', 'Light does not make ATP directly. It powers a proton gradient, and the gradient drives ATP synthase.'],
      recap: 'Light lifts electrons taken from water, which releases oxygen, and the electrons end up in NADPH. On the way they build a proton gradient that ATP synthase uses to make ATP.',
      questions: [
        [0, 'Why does photosystem II need water?', 'To replace the electrons that its chlorophyll loses', ['To cool the chlorophyll', 'To dissolve carbon dioxide', 'To carry sugar out of the thylakoid'], 'Light removes electrons from chlorophyll, and water supplies new ones. Oxygen is what is left over.'],
        [0, 'Algae get water containing heavy oxygen, and carbon dioxide containing normal oxygen. Where does the heavy oxygen first appear?', 'In the oxygen gas they release', ['Only in newly made sugar', 'In the carbon dioxide around them', 'In ATP'], 'Oxygen gas is made by splitting water, so the marked atoms leave in the gas.'],
        [0, 'What finally accepts the electrons that travel along the chain?', 'NADP⁺, which becomes NADPH', ['Oxygen, which becomes water', 'ADP, which becomes ATP', 'Carbon dioxide, which becomes sugar'], 'The electrons end on NADP⁺. Oxygen accepts electrons in respiration, which is a different process.'],
        [1, 'What directly drives ATP synthase in a thylakoid?', 'Protons flowing from inside the thylakoid to the stroma', ['Light striking the enzyme', 'Electrons passing through the enzyme', 'Oxygen leaving the leaf'], 'The proton gradient pushes protons through ATP synthase. Light and electrons only help to build that gradient.'],
        [1, 'A chemical makes the thylakoid membrane leak protons. What happens in the light?', 'Electrons can still move, but much less ATP is made', ['No light can be absorbed', 'More ATP is made, because protons move faster', 'Nothing changes, because light makes ATP directly'], 'Leaking protons bypass ATP synthase, so the gradient’s energy is lost. Light absorption does not depend on the gradient.'],
        [1, 'Which change would build up the proton gradient fastest in a healthy thylakoid?', 'Brighter light, up to the point where the system is saturated', ['Darkness', 'Removing all water', 'Blocking the electron chain'], 'More light moves more electrons, and so pumps more protons. The other three stop the electron flow.']
      ]
    },
    {
      id: 'calvin-cycle-of-photosynthesis', title: 'The Calvin cycle', stage: 'core', prerequisites: ['light-reactions-of-photosynthesis'],
      summary: 'How carbon dioxide is captured and turned into sugar.',
      objectives: ['Describe what rubisco and the cycle do with carbon dioxide', 'Predict what happens to the cycle when light or carbon dioxide runs out'],
      intro: 'The light reactions have filled up ATP and NADPH. Now the chloroplast spends them on building sugar.',
      sections: [
        ['Fix, reduce, regenerate', 'The enzyme rubisco attaches carbon dioxide to a five-carbon molecule called RuBP. The product splits at once into two three-carbon molecules. This step is called carbon fixation.\n\nATP and NADPH then turn these molecules into a three-carbon sugar, G3P. Most of the G3P is used, with more ATP, to rebuild RuBP so that the cycle can go on. The rest leaves the cycle and is used to make glucose, starch, cellulose and more.', 'Three turns of the cycle fix three CO₂ and make six G3P. Five are recycled into RuBP, and one is the profit. That costs 9 ATP and 6 NADPH.'],
        ['Why it stops in the dark', 'The Calvin cycle does not use light directly, but it depends on ATP and NADPH, which run out within moments once the light reactions stop. In most plants the cycle therefore slows and stops in the dark.\n\nIf carbon dioxide runs out instead, rubisco has nothing to attach. RuBP then builds up, because it is still being made but not used.', 'Switch off the lamp and the three-carbon product of fixation piles up for a moment: carbon dioxide is still being fixed, but there is no ATP or NADPH left to turn the product into sugar.']
      ],
      misconceptions: ['The Calvin cycle is sometimes called the dark reactions, but it does not need darkness, and in most plants it stops at night.', 'The cycle does not release glucose directly. It releases a three-carbon sugar from which glucose is made.'],
      recap: 'Rubisco fixes carbon dioxide onto RuBP, and ATP and NADPH turn the product into sugar while RuBP is rebuilt. Without light there is soon no ATP or NADPH, so the cycle stops.',
      questions: [
        [0, 'What does rubisco do in the Calvin cycle?', 'It attaches carbon dioxide to RuBP', ['It splits water into oxygen and protons', 'It absorbs light', 'It makes ATP from ADP'], 'Rubisco carries out carbon fixation. The other jobs belong to the light reactions.'],
        [0, 'Three carbon dioxide molecules are fixed and six G3P are made. Why can only one G3P leave the cycle?', 'The other five are needed to rebuild RuBP', ['The other five are broken down to release oxygen', 'The other five become ATP', 'The other five are turned back into carbon dioxide'], 'Without regenerating RuBP the cycle would stop. Five G3P hold 15 carbons, exactly what three RuBP need.'],
        [0, 'What are ATP and NADPH used for after carbon dioxide has been fixed?', 'To turn the three-carbon product into the sugar G3P', ['To split carbon dioxide into carbon and oxygen', 'To send sugar into the thylakoid', 'To absorb more light'], 'They provide the energy and electrons that make sugar out of the fixed carbon. ATP is also used to rebuild RuBP.'],
        [1, 'The light is switched off, but carbon dioxide is plentiful. Why does sugar production soon stop?', 'ATP and NADPH are no longer being made', ['Rubisco needs to absorb light to hold carbon dioxide', 'Carbon dioxide cannot enter a leaf in the dark', 'Oxygen runs out'], 'The cycle depends on the products of the light reactions. The enzyme does not absorb light itself.'],
        [1, 'Light stays on, but carbon dioxide suddenly runs out. What builds up at first?', 'RuBP', ['The three-carbon product of fixation', 'Carbon dioxide', 'Glucose'], 'RuBP is still being rebuilt for a while but has nothing to join with. The product of fixation falls instead.'],
        [1, 'Which statement about the Calvin cycle in a typical plant is right?', 'It runs mainly in the day, because it needs the products of the light reactions', ['It runs only at night', 'It runs equally fast in light and darkness', 'It must absorb light with its own chlorophyll'], 'It uses no light directly but needs a steady supply of ATP and NADPH.']
      ]
    },
    {
      id: 'photosynthesis-as-a-whole', title: 'Photosynthesis as a whole', stage: 'target', prerequisites: ['calvin-cycle-of-photosynthesis'],
      summary: 'How the two stages depend on each other, and what limits the overall rate.',
      objectives: ['Explain how the two stages depend on each other', 'Predict which factor limits photosynthesis in a situation'],
      intro: 'You have both stages. Put them together, and you can predict how a real plant responds to its surroundings.',
      sections: [
        ['Two stages, one loop', 'The light reactions turn light and water into ATP, NADPH and oxygen. The Calvin cycle uses that ATP and NADPH to turn carbon dioxide into sugar, and returns ADP, phosphate and NADP⁺.\n\nEach stage supplies the other. If the Calvin cycle stops, NADP⁺ and ADP are not returned, and the light reactions slow down as well, even in bright light.', 'Block rubisco in a bright room. Sugar production stops first. Soon oxygen release falls too, because there is little NADP⁺ left to accept electrons.'],
        ['The limiting factor', 'At any moment the rate is held back by whichever requirement is shortest: light, carbon dioxide or a suitable temperature. Adding more of anything else changes little. This is the idea of a limiting factor.\n\nTemperature works through enzymes. Warming speeds them up to a point, beyond which they work worse and the rate falls. Plants short of water also close their leaf pores, called stomata, which cuts off carbon dioxide.', 'As light increases from darkness, the rate climbs and then levels off. On the flat part light is no longer the limit. If extra carbon dioxide now raises the rate, carbon dioxide was the limit.']
      ],
      misconceptions: ['More light does not always mean more photosynthesis. Once another factor is limiting, extra light adds nothing and can do damage.', 'The two stages are not independent. Each uses what the other produces.'],
      recap: 'The light reactions and the Calvin cycle feed each other through ATP, NADPH and their empty forms. The overall rate is set by whichever factor is in shortest supply.',
      questions: [
        [0, 'What does the Calvin cycle send back that the light reactions need?', 'ADP, phosphate and NADP⁺', ['Oxygen and water', 'Sugar and starch', 'Chlorophyll'], 'The empty carriers return to be loaded again. Without them, the light reactions have nothing to fill.'],
        [0, 'A poison blocks rubisco in a brightly lit leaf. Why does oxygen release soon fall as well?', 'NADPH is not used up, so little NADP⁺ is left to accept electrons', ['Rubisco is the enzyme that makes oxygen', 'The poison must also destroy chlorophyll', 'Oxygen is made from carbon dioxide'], 'With no NADP⁺ returning, electrons back up, and less water is split. Oxygen comes from water, not from rubisco or carbon dioxide.'],
        [0, 'Which path does energy take through photosynthesis?', 'Light, then ATP and NADPH, then sugar', ['Sugar, then ATP and NADPH, then light', 'Light, then sugar, then ATP and NADPH', 'Carbon dioxide, then light, then sugar'], 'Energy is first captured in the carriers, and then spent on building sugar.'],
        [1, 'In a greenhouse, brighter lamps no longer raise the rate, but extra carbon dioxide does. What was limiting?', 'Carbon dioxide', ['Light', 'Water', 'Oxygen'], 'The factor whose increase raises the rate is the limiting one. Light was already sufficient.'],
        [1, 'On a hot, dry afternoon a plant closes its stomata. Why does photosynthesis slow, even in full sun?', 'Less carbon dioxide can enter the leaf', ['Less light can enter the leaf', 'Chlorophyll leaves through the stomata', 'Oxygen can no longer enter to be used up by the light reactions'], 'Closing the pores saves water but cuts off the supply of carbon dioxide. Light still reaches the leaf.'],
        [1, 'A plant in dim light at a comfortable temperature gets extra carbon dioxide. What is the most likely result?', 'Little change, because light is limiting', ['The rate doubles', 'The rate falls to zero', 'The plant releases carbon dioxide instead of oxygen for good'], 'When light is the shortest supply, more carbon dioxide helps little. More light would raise the rate.']
      ]
    }
  ]
};
