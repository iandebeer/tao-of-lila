/* Shared, read-only guidance. Opening help never submits or advances a journey. */
(() => {
  const guidance = {
    bookshop: ["The Bookshop", "Discover the book and choose whose eyes to read through.", "Turn the illustrated pages with the arrows or horizontal swipes. Personal, historical and fictional perspectives each open an independent journey. {koan}"],
    monk: ["Ask the Monk", "Ask your own question and continue the conversation.", "The return arrow restores the tile and side you were viewing. AI is optional and requires your account consent. The disclosure explains the profile, casting and conversation context; private diary prose is excluded."],
    bookshelf: ["Welcome back to the Bookshop", "The game book and your named diaries hold your journeys.", "Open Dao of Leela to resume the selected persona, including a casting awaiting a move. Open a named diary to read or write. With several personas, choose their diaries directly. The new book creates another persona."],
    splash: ["Welcome to the Dao of Leela", "Explore Leela, the I Ching and your own reflection.", "Sign in to return to the Bookshop, or create an account to discover the book. A new persona begins before the board. Cast six yarrow lines, explore the illustrated hexagram, then activate the die. Save an enduring personal question before casting. Reflections are optional."],
    login: ['Return to your journey', 'Sign in to access your Personas and their saved journeys.', 'Enter your registered user ID and password, then choose Log In.'],
    signup: ['Begin your journey', 'Create an account to keep your Personas, questions, castings, and reflections together.', 'Enter a user ID, email and password of at least 10 characters, then Create an account. AI is optional and off by default. Email recovery is not yet available.'],
    personas: ['Choose a Persona', 'Each Persona offers a distinct perspective with its own journey.', 'Select a leather diary to see its closed cover, or choose New diary to create a persona on its first paper page. Private casting keeps a question in mind without a saved diary entry.'],
    'diary-cover': ['Your persona’s diary', 'The closed cover keeps this persona’s profile and encounters together.', 'Swipe left to open this diary, tap the cover, or press Enter or Space. The cloth bookmark opens the latest completed saved AI reading when available. Continue journey resumes the current encounter.'],
    diary: ["Your persona’s diary", "One enduring personal question sits above your chronological reflections.", "Use the plus icon to focus a new reflection, then Save reflection. Editing an existing reflection saves as you pause. Save question changes the enduring question without creating an entry. Choose a date to revisit a reflection. The pencil edits the persona and title; export and print retain your writing. Delete a reflection individually; delete a complete diary from My Personas with confirmation. The return arrow restores the tile you were viewing."],
    'saved-reading': ['Saved reading', 'This is the saved interpretation for the dated encounter.', 'Read at your own pace, then Return to diary. Opening this bookmark never generates another reading or changes your journey.'],
    settings: ['Account preferences', 'Choose whether to use OpenAI for future readings.', 'Leave AI unchecked for source texts and normal reflection and movement. Save preferences before the next reading. Saved AI readings remain available.'],
    tile: ["Your Leela tile", "An illustrated card and a place to cast again whenever you wish.", "Tap the artwork or use Turn card / Enter to flip. Swipe horizontally or use the visible arrows to browse numbered tiles. Browsing does not change your game position. Scroll the reverse vertically. The home icon returns to your actual place when exploring another tile. Landing unlocks a tile permanently for this persona; its lock becomes a vortex or yellow-stalk casting pictogram. Explore a vortex tile before tapping its vortex to travel; you cannot begin another casting there. An older visited tile’s control returns to your current place first. Arrivals remain in the reverse references. The monk portrait on the left opens consultation; the diary pictogram on the right opens your diary. {koan}"],
    'private-casting': ['Private I Ching casting', 'Hold your question in mind while casting the yarrow stalks.', 'Generate six lines, then read the primary and resulting hexagrams and their interpretation. Nothing is added to a persona or journey. Leaving this page clears the reading.'],
    'create-persona': ['Create a Persona', 'Define the perspective from which you will experience the journey.', 'Give your Persona a name and add useful details. You may generate and accept an optional avatar. Choose Save diary to close the book with the saved persona.'],
    'edit-persona': ['Edit your Persona', 'Refine the perspective and details of an existing Persona.', 'Update the fields you wish to change, optionally generate and accept an avatar, then choose Save changes.'],
    progress: ['Your current experience', 'See your Persona’s current experience tile, where you came from, and possible movements.', 'Select a tile to explore its meaning. Choose Bring a question or Refine your question to prepare for casting.'],
    question: ["Before casting", "{koan}", "Save your enduring personal question in the diary, then select the yellow yarrow stalks to cast. A reflection is optional."],
    casting: ['The yarrow stalk casting', 'Hold your question in mind as the stalk ceremony forms six hexagram lines, from bottom to top.', 'Tap the stalks to cast the next line. After line six, the primary hexagram opens automatically. The tile pictogram becomes available only after all six lines are complete. It returns to your Leela tile; its casting pictogram reopens your saved casting.'],
    interpretation: ["The hexagram tile", "Explore the primary hexagram and its changing lines.", "Tap the artwork or use Turn card / Enter to flip. Swipe horizontally or use Primary / Resulting controls to browse the casting pair. The strip opens the resulting hexagram, changing-line texts and the die. The die commits the landing. If it has a vortex, explore that tile and tap its vortex to travel before casting again. Zero changes has no resulting transformation. Before entry, changing-line count chooses tile 1–6; zero remains off-board. Diary and monk visits are optional."],
    reflection: ["A place for reflection", "Your reflections are optional and belong in your persona’s diary.", "Open the diary icon to write, or activate the hexagram’s die to move."],
    movement: ["Activate the die", "Your saved casting determines the move and any vortex transition.", "Activate the die beneath the primary hexagram to return to the new Leela tile. A saved move can be applied only once."],
    history: ['Your journey journal', 'Revisit saved questions, castings, interpretations, and personal reflections.', 'Expand an entry to read it. Choose Return to the journey when you are ready to continue.'],
    completion: ['Journey complete', 'Review your place of arrival and the encounters recorded along the way.', 'Expand the journal entries to revisit your reflections. Use My Personas to choose another perspective or create a new one.'],
    paused: ['A moment of stillness', 'Your last accepted journey step is kept so you can return when ready.', 'Choose Resume the journey to continue from your saved place.'],
    'state-view': ['Explore a tile or hexagram', 'Read the meaning, symbolic associations, and available context of the selected experience tile or hexagram.', 'Follow the reference controls to explore further, or close the state view to return to your journey.'],
    yarrow: ['The yarrow ceremony', 'Explore the six-line casting ceremony on its own.', 'Choose Continue to advance through each stalk step and build the hexagram from bottom to top. Return to the journey using the link above.'],
    prototype: ['Journey prototype', 'This diagnostic page provides the earlier journey controls for saved prototype castings.', 'Sign in to inspect or continue a prototype journey, or follow the journey interface link to create or select a Persona.'],
    lab: ['Interpretation lab', 'Explore the relationship between a primary and resulting hexagram and a question about a Leela state.', 'Enter the King Wen numbers, your question, and a Leela state. Choose Preview casting to inspect the pair, or Request interpretation to request a reading.'],
    'admin-login': ['Administrator sign in', 'Access the private, read-only usage dashboard.', 'Enter the administrator password and choose Continue. First-time setup also requires the configured one-time setup secret.'],
    admin: ['Usage dashboard', 'Review player participation, casting totals, and movement activity.', 'Choose a reporting period, use Refresh for current data, and use Previous or Next to browse players. Sign out when finished.'],
    landing: ['Play or read', 'Choose how you would like to explore the Dao of Leela.', 'Follow Play to begin a journey, or Read to explore the introduction and user manual.'],
    reading: ['The reading room', 'Explore the ideas behind Leela and practical guidance for your journey.', 'Choose the introduction or user manual, or follow Play Leela to begin.'],
    introduction: ['An invitation to Leela', 'Discover the contemplative ideas behind Leela, the Book of Changes, and personal reflection.', 'Read at your own pace, open the user manual for practical steps, or follow Play Leela to begin.'],
    guide: ['Your first journey', 'Learn how to create a Persona, ask a question, cast, reflect, and continue your journey.', 'Follow the guide in order or use its links to find a topic. Choose Play Leela when you are ready to practise.'],
    missing: ['Find your way back', 'The requested reading page could not be found.', 'Choose Return to the reading room to find the introduction and user manual.']
  };
  guidance.progress = guidance.tile;
  guidance.result = guidance.interpretation;
  let current = document.body.dataset.screenInfo || 'splash';
  let dialog, stateHint='';
  const buttonMarkup = key => `<button type="button" class="leela-info-button" data-screen-info-key="${key}" aria-label="Info about this screen" aria-haspopup="dialog" title="About this screen"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M9 10h5v9h3v2H7v-2h3v-7H9Z" fill="#344b38" stroke="#8e6c37" stroke-width=".6"/><circle cx="12" cy="5.5" r="2" fill="#344b38" stroke="#8e6c37" stroke-width=".6"/></svg></button>`;
  const host = document.querySelector('[data-screen-info-host]') || (() => {
    const bar = document.createElement('div');
    bar.className = 'leela-info-bar';
    document.body.prepend(bar);
    return bar;
  })();
  host.insertAdjacentHTML('afterbegin', buttonMarkup(current));
  const primaryButton = host.querySelector('[data-screen-info-key]');
  function close() { if (dialog?.open) dialog.close(); }
  function update(key, hint='') {
    stateHint=hint;
    if (key !== current) close();
    current = Object.hasOwn(guidance, key) ? key : 'splash';
    primaryButton.dataset.screenInfoKey = current;
  }
  function open(key, trigger) {
    if (dialog?.open) return;
    const [title, purpose, next] = guidance[key] || guidance[current];
    dialog = document.createElement('dialog');
    const activeDialog = dialog;
    dialog.className = 'leela-info-dialog';
    dialog.setAttribute('aria-labelledby', 'leela-info-title');
    dialog.setAttribute('aria-describedby', 'leela-info-purpose leela-info-next');
    const heading = document.createElement('h2');
    const wording=value=>value.replaceAll('{koan}',globalThis.LeelaBookshopPrompt?.replace(/\n/g,' ')||'');
    heading.id = 'leela-info-title'; heading.textContent = title;
    const description = document.createElement('p');
    description.id = 'leela-info-purpose'; description.textContent = wording(purpose);
    const nextHeading = document.createElement('h3'); nextHeading.textContent = 'How to continue';
    const nextStep = document.createElement('p');
    nextStep.id = 'leela-info-next'; nextStep.textContent = wording(stateHint&&key===current?stateHint:next);
    const dismiss = document.createElement('button');
    dismiss.type = 'button'; dismiss.textContent = 'Close'; dismiss.autofocus = true;
    dismiss.addEventListener('click', close);
    dialog.append(heading, description, nextHeading, nextStep);
    if(document.querySelector('.tile-companions')||document.body.dataset.journeyScreen){
      const legend=document.createElement('section');legend.className='help-icon-legend';
      const items=[['Persona','Your portrait opens the enduring question. Change personas through My Personas.','#persona-orb'],['Diary and bookmarks','The diary opens at its own saved reading position. The game book resumes the independently saved casting or board position. Both are bookmarked automatically.','[data-action="open-diary"]'],['Yarrow stalks','Save the enduring question, then use the stalks to cast six lines. The primary hexagram opens first.','[data-action="direct-cast"]'],['Reading controls','Left: resulting hexagram, middle: changing lines, right: movement die. Changing lines are marked by outlines and dots as well as colour.','.reading-actions'],['Locked tiles and vortex','A closed padlock means unvisited. Browsing reference text never unlocks a tile. Only the persona at a vortex origin can activate travel.','.leela-live-footer'],['Turn and browse','Tap artwork or Turn card to flip. Use arrows or horizontal swipes to browse. Scroll text vertically; text selection and forms do not flip the card.','.card-turn'],['Reflections','Write and Save to diary on a reading, or Save reflection in the diary. Empty forms do not create entries.','.tile-reflection button'],['Ask the Monk','The monk portrait opens an optional conversation. Close or Back restores your place.','[data-action="consult-monk"]']];
      for(const [title,text,selector] of items){const section=document.createElement('section'),h=document.createElement('h3'),p=document.createElement('p');h.textContent=title;p.textContent=text;const source=document.querySelector(selector+' svg,'+selector+' img');if(source){const icon=source.cloneNode(true);icon.removeAttribute('id');icon.setAttribute('aria-hidden','true');h.prepend(icon);}section.append(h,p);legend.append(section);}dialog.append(legend);
    }
    dialog.append(dismiss);
    dialog.addEventListener('close', () => {
      activeDialog.remove();
      if (dialog === activeDialog) dialog = null;
      if (trigger?.isConnected) trigger.focus({preventScroll: true});
    }, {once: true});
    dialog.addEventListener('click', event => {
      if (event.target !== activeDialog) return;
      const r = activeDialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
    });
    document.body.append(dialog);
    dialog.showModal();
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-screen-info-key]');
    if (!button) return;
    event.preventDefault();
    open(button.dataset.screenInfoKey, button);
  });
  window.LeelaScreenInfo = {update, buttonMarkup};
})();
