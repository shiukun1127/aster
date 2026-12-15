'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function has(pattern, message) {
  assert.match(html, pattern, message);
}

test('portrait home shortcuts route to existing ASTER destinations', () => {
  has(/class="home-mobile-actions"/, 'mobile shortcut group exists');
  has(/onclick="go\('party'\)"/, 'companion shortcut routes to party');
  has(/onclick="startCampfireScene\(\)"/, 'story shortcut opens the playable scene');
  has(/onclick="go\('record'\)"/, 'study shortcut routes to the record page');
});

test('home does not render the global navigation over its own illustrated navigation', () => {
  has(/body:has\(#home\.active\) \.aster-image-nav\{display:none!important\}/,
    'global navigation is hidden while the dedicated home navigation is active');
  has(/<nav class="aster-v4-bottom" aria-label="メインメニュー">/,
    'home keeps its own illustrated navigation');
  has(/<nav class="nav aster-image-nav" aria-label="メインナビゲーション">/,
    'other pages keep the global navigation');
});

test('global navigation keeps all six primary mobile destinations', () => {
  for (const page of ['home', 'party', 'record', 'quest', 'map', 'shop']) {
    has(new RegExp('data-page="' + page + '"'), page + ' navigation entry exists');
  }
});

test('mobile companion roster and profile use responsive surfaces', () => {
  has(/\.party-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/,
    'companion cards use a two-column mobile grid');
  has(/\.profile-sheet\{width:100%;max-height:94dvh/,
    'profile sheet fits the mobile viewport');
  has(/env\(safe-area-inset-bottom\)/,
    'mobile surfaces respect the bottom safe area');
});

test('talking to a companion opens the illustrated conversation sheet', () => {
  has(/id="companionDialogueModal"/, 'conversation dialog exists');
  has(/function showCompanionDialogue\(ch,line,bond\)/, 'conversation presenter exists');
  has(/function talkCompanion\(id\)[\s\S]*?showCompanionDialogue\(ch,line,bond\)/,
    'existing companion dialogue is presented in the conversation UI');
  has(/id="companionDialoguePortrait"/, 'conversation includes the character portrait');
  has(/id="companionDialogueBond"/, 'conversation includes bond level');
});

test('companion conversation links to that companion\'s unlocked personal story', () => {
  has(/id="companionDialogueStory"/, 'conversation includes a personal-story action');
  has(/let activeDialogueCompanionId=null/, 'dialogue retains the active companion identifier');
  has(/function openCompanionStoryFromDialogue\(\)[\s\S]*?openCompanionStory\(id\)/,
    'story action routes to the active companion existing story handler');
  has(/const unlockedEpisodes=episodes\.filter\(ep=>total\(\)>=ep\.unlock\)\.length/,
    'story action reflects only episodes already unlocked by existing study-time rules');
  has(/if\(storyButton\)\{[\s\S]*?storyButton\.disabled=unlockedEpisodes===0/,
    'unavailable personal stories remain disabled');
  has(/companion-dialogue-actions/, 'conversation actions are grouped for mobile layout');
});

test('companion conversation visualizes existing bond progress accessibly', () => {
  has(/id="companionDialogueBondDetail"/, 'conversation shows minutes remaining or max-level status');
  has(/id="companionDialogueBondBar"[^>]*role="progressbar"/,
    'bond progress exposes progressbar semantics');
  has(/bond\.percent/, 'progress uses the existing companion bond percentage');
  has(/bond\.level>=10\?'最大絆レベルに到達/, 'maximum bond level has a completed state');
  has(/prefers-reduced-motion:reduce\)\{\.companion-dialogue-bond-track i\{transition:none\}\}/,
    'bond progress animation respects reduced-motion preferences');
});

test('home companion scene reflects the current time-of-day period', () => {
  has(/id="homeTimeMood"/, 'home dialogue displays a time-of-day indicator');
  has(/function homeTimeMood\(\)/, 'time-of-day label is derived from local clock');
  has(/hour>=5&&hour<11/, 'morning period is represented');
  has(/hour>=11&&hour<16/, 'daytime period is represented');
  has(/hour>=16&&hour<19/, 'evening period is represented');
  has(/mood\.setAttribute\('aria-label',time\.text\+'の時間帯'\)/,
    'time-of-day indicator has a localized accessible label');
});

test('conversation and story sheets can be dismissed accessibly', () => {
  has(/function closeCompanionDialogue\(event\)/, 'conversation close handler exists');
  has(/event\.key==='Escape'.*closeCompanionDialogue\(\)/, 'conversation supports Escape dismissal');
  has(/aria-modal="true" aria-labelledby="companionDialogueName"/,
    'conversation declares modal semantics');
  has(/aria-modal="true" aria-labelledby="campfireTitle"/,
    'campfire story declares modal semantics');
});

test('quest, study, and story surfaces have compact-screen rules', () => {
  has(/#quest>\.section h2/, 'quest heading has a mobile treatment');
  has(/\.timer-controls\{display:grid;grid-template-columns:1fr 1fr;/, 'timer actions reflow for mobile');
  has(/\.story-book\{width:100%;max-height:91dvh/,
    'story book becomes a mobile bottom sheet');
  has(/\.campfire-card\{width:100%;max-height:92dvh/,
    'playable campfire scene becomes a mobile bottom sheet');
});

test('reduced-motion preferences are respected', () => {
  has(/@media\(prefers-reduced-motion:reduce\)/,
    'reduced-motion media query exists');
});

test('claiming a quest opens an accessible reward celebration after saving', () => {
  has(/id="questRewardModal" role="presentation"/, 'quest reward backdrop exists');
  has(/role="dialog" aria-modal="true" aria-labelledby="questRewardTitle"/,
    'reward celebration exposes accessible dialog semantics');
  has(/id="questRewardExp"/, 'reward shows experience gained');
  has(/id="questRewardCoins"/, 'reward shows coins gained');
  has(/function showQuestReward\(exp,coins\)/, 'reward presenter exists');
  has(/function questClaim\(key,q\)[\s\S]*?if\(!save\(\)\)\{db=JSON\.parse\(previous\);return\}render\(\);showQuestReward\(q\.exp,q\.coins\)/,
    'celebration only opens after the existing save succeeds');
  has(/function closeQuestReward\(event\)/, 'reward dialog can be dismissed');
  has(/event\.key==='Escape'.*closeQuestReward\(\)/, 'reward dialog supports Escape dismissal');
});

test('quest reward celebration respects mobile safe areas and reduced motion', () => {
  has(/\.quest-reward-backdrop\{align-items:end;padding:0\}/,
    'reward becomes a bottom sheet on mobile');
  has(/calc\(20px \+ env\(safe-area-inset-bottom\)\)/,
    'reward close action clears the iPhone home indicator');
  has(/@media\(prefers-reduced-motion:reduce\)\{\.quest-reward-backdrop,\.quest-reward-card\{transition:none\}/,
    'reward animation respects reduced-motion preferences');
});

test('story reader has accessible chapter navigation and reading progress', () => {
  has(/id="storyModal" onclick="closeStory\(event\)"/, 'story modal backdrop remains dismissible');
  has(/role="dialog" aria-modal="true" aria-labelledby="storyTitle" aria-describedby="storyText"/,
    'story reader declares dialog semantics');
  has(/id="storyReadingBar"/, 'story reader includes a progress indicator');
  has(/function updateStoryReadingProgress\(\)/, 'reading progress follows scroll position');
  has(/function navigateStoryChapter\(direction\)/, 'reader can move between chapters');
  has(/function renderStoryReaderNavigation\(\)[\s\S]*?total\(\)<next\.unlock/,
    'next chapter stays locked until its existing study-time requirement is met');
  has(/function closeStory\(e\)[\s\S]*?storyReturnFocus\.focus\(\)/,
    'closing the story reader restores focus');
});

test('story reader supports keyboard navigation and mobile reading layout', () => {
  has(/event\.key==='Escape'\)\{event\.preventDefault\(\);closeStory\(\)/,
    'Escape closes the reader');
  has(/if\(event\.shiftKey&&document\.activeElement===first\)/,
    'keyboard focus is contained at the first control');
  has(/\.story-book\{width:100%;max-height:91dvh/,
    'story reader uses a mobile full-width sheet');
  has(/calc\(18px \+ env\(safe-area-inset-bottom\)\)/,
    'story reader respects the iPhone bottom safe area');
  has(/@media\(prefers-reduced-motion:reduce\)\{\.story-reading-progress i\{transition:none\}\}/,
    'reading progress respects reduced-motion settings');
});


test('companion profile visualizes bond progress and links directly to conversation', () => {
  has(/id="profileBondBar"[^>]*role="progressbar"/, 'profile bond meter exposes progressbar semantics');
  has(/id="profileBondLevel"/, 'profile shows the current bond level');
  has(/bond.percent/, 'profile meter uses the existing bond percentage');
  has(/bond.level>=10\?'最大絆レベルに到達/, 'profile shows the max-level state');
  has(/id="profileTalkButton"/, 'profile includes a direct conversation action');
  has(/function talkCompanionFromProfile\(id\)[\s\S]*?closeProfile\(\);talkCompanion\(id\)/,
    'profile conversation action closes the sheet and reuses the existing talk flow');
  has(/@media\(prefers-reduced-motion:reduce\)\{\.profile-bond-track i\{transition:none\}\}/,
    'profile bond animation respects reduced-motion preferences');
});


test('companion profile reflects and edits the current party composition', () => {
  has(/id="profilePartyStatus" aria-live="polite"/, 'profile announces current party status');
  has(/id="profilePartyButton"/, 'profile includes a party composition action');
  has(/let members=partyMembers\(\),joined=members\.includes\(id\),leader=/,
    'profile status derives from existing party membership and leader state');
  has(/partyButton\.onclick=\(\)=>\{togglePartyMember\(id\);openCompanionProfile\(id\)\}/,
    'party action reuses existing membership mutation and refreshes the profile');
  has(/joined&&members\.length===1/, 'the last party member cannot be removed');
  has(/!joined&&members\.length>=3/, 'party action respects the three-member limit');
});

test('companion profile behaves as an accessible keyboard modal', () => {
  has(/class="profile-sheet" role="dialog" aria-modal="true" aria-labelledby="profileName" aria-describedby="profileQuote"/,
    'profile sheet declares an accessible modal dialog');
  has(/if\(!profileModal\.classList\.contains\('show'\)\)profileReturnFocus=document\.activeElement/,
    'profile remembers its opener without overwriting it during refresh');
  has(/if\(profileClose\)profileClose\.focus\(\)/, 'opening profile moves focus into the dialog');
  has(/event\.key==='Escape'\)\{event\.preventDefault\(\);closeProfile\(\)/, 'Escape closes the profile');
  has(/document\.activeElement===first\|\|!modal\.contains\(document\.activeElement\)/, 'Shift+Tab keeps focus inside the profile');
  has(/document\.activeElement===last\|\|!modal\.contains\(document\.activeElement\)/, 'Tab keeps focus inside the profile');
  has(/profileReturnFocus\.focus\(\)/, 'closing the profile restores focus to its opener');
});

test('companion profile can assign an existing party member as leader', () => {
  has(/id="profileLeaderButton"/, 'profile includes a leader assignment action');
  has(/leaderButton\.disabled=locked\|\|!joined\|\|leader/, 'leader action is disabled for locked, unjoined, or current leader companions');
  has(/leaderButton\.onclick=\(\)=>\{chooseCompanion\(id\);openCompanionProfile\(id\)\}/, 'leader action reuses existing persistence and refreshes profile state');
  has(/leaderButton\.textContent=leader\?'★ リーダーに設定中':'リーダーにする ★'/, 'profile identifies the active leader');
});

test('home party characters display their existing bond level', () => {
  has(/let bond=companionBond\(ch\.id\);return '<button class="home-hero-character/,
    'home character cards derive their bond from existing records');
  has(/class="home-hero-bond">✧ Lv\.'\+bond\.level/,
    'home character cards show the bond level');
  has(/プロフィールを開く/, 'home character buttons describe their accessible action');
});

test('companion profile presents a numbered archive identity and resilient mobile detail cards', () => {
  has(/class="profile-archive-label"/, 'profile identifies itself as a character archive');
  has(/id="profileArchiveIndex" aria-label="図鑑登録番号"/, 'profile exposes a numbered archive record');
  has(/archiveIndex=PARTY\.findIndex\(x=>x\.id===id\)\+1/, 'archive number derives from the existing roster order');
  has(/String\(PARTY\.length\)\.padStart\(2,'0'\)/, 'archive count derives from the existing roster size');
  has(/i<2\?' profile-detail-featured'/, 'introduction and origin receive visual priority without changing character copy');
  has(/\.profile-detail-featured\{grid-column:1\/-1/, 'featured details span the mobile detail grid');
  has(/\.profile-sheet button:focus-visible\{outline:2px solid/, 'profile actions have a visible keyboard focus treatment');
  has(/@media\(max-width:380px\)\{\.profile-sheet\{padding-left:13px/, 'profile detail spacing adapts to narrow phones');
});

test('companion index supports search and roster-aware filters', () => {
  has(/id="companionSearch" type="search"/, 'companion archive has an accessible search field');
  has(/function setPartyArchiveFilter\(filter\)/, 'archive filter state is controlled by a dedicated function');
  has(/\['all','available','locked','party'\]/, 'archive supports all, met, undiscovered, and party filters');
  has(/profile\.title,profile\.personality/, 'search includes existing profile metadata');
  has(/button\.setAttribute\('aria-pressed',String\(button\.dataset\.filter===partyArchiveFilter\)\)/, 'active filter state is announced accessibly');
  has(/id="companionIndexCount" aria-live="polite"/, 'visible result count is announced');
  has(/companion-index-empty/, 'empty results provide a recovery action');
  has(/function clearCompanionSearch\(\)/, 'search can be cleared and refocused');
});
