'use strict';
// Preserve pre-toolkit dashboard bookmarks and player-profile shares.
// Root and /training/ now render the HELP toolkit. A legacy clan hash belongs
// to /dashboard/, while #panel-* and calculator anchors belong to the toolkit.
(function(){
  if(typeof window==='undefined'||!window.location)return;
  if(window.location.pathname==='/dashboard/'||window.location.pathname==='/dashboard')return;
  var hash=window.location.hash.slice(1);
  var pages=new Set(["clan","overview","players","activity","records","player-profile","full-stats","season","modes","weapons","survival","compare","rivalries","teammates","chemistry","squads","matches","match-lab","lobbies","scouting","intel","leaderboard","awards","historical","global","clan-matches","analysis","ratings","trends","sources","data-tools","health","help"]);
  if(hash.startsWith('matches/player/')||hash.startsWith('player/')||pages.has(hash))
    window.location.replace('/dashboard/'+window.location.hash);
})();
