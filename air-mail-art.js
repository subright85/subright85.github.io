export function drawMailPlane(g, x, y, clock, banner = true) {
    const rect = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    function poly(points, color) {
      g.beginPath();
      points.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py));
      g.closePath(); g.fillStyle = color; g.fill();
    }
    g.save(); g.translate(Math.round(x),Math.round(y));
    // A tug line, fluttering swallowtail pennant and two-blade propeller.
    if (banner) {
      const lift=Math.round(Math.sin(clock*4)*2);
      rect(-42,1,22,1,'#6b777a');
      poly([[-81,-4+lift],[-42,-6],[-42,6],[-81,8+lift],[-77,2+lift]],'#f9e6b9');
      g.fillStyle='#99523f'; g.font='bold 8px monospace'; g.fillText('AIR MAIL',-79,4+lift);
    }
    poly([[-23,0],[-23,-10],[-18,-10],[-14,-2],[-1,-2],[3,-8],[11,-8],[14,-3],[22,-2],[23,2],[16,5],[-12,5]],'#bc4a39');
    rect(4,-7,6,4,'#a3dadb'); rect(-13,1,32,2,'#f9d78f');
    poly([[-3,2],[10,2],[-3,12],[-14,12]],'#913f39');
    rect(22,-1,3,3,'#453f41'); const blade=2+Math.round(Math.abs(Math.sin(clock*28))*8);
    rect(24,-blade,2,blade*2,'#4d5559'); g.restore();
}


// The courier is painted on the same one-pixel grid as the terrain and stamps.
// Row runs retain crisp scarf, satchel and boots without scaling a separate asset.
const courierRows = [
    ".....RRRRRR...",
    "...RRRrrrrRR..",
    "...RrrrrrrrrR.",
    "....RRRRRRRRRR",
    ".....ssssskS..",
    ".....sssssSS..",
    "......SSSSS...",
    "....YYyyyyy...",
    "..YYYyyTTtT...",
    ".YY..tTTTTt...",
    "....BTTTTTTt..",
    "...BbBTTTTTt..",
    "...BbBTTTTTt..",
    "....BTTTTTt...",
    ".....TTtTT...."
  ];
const courierInk={R:'#8b3936',r:'#d76647',s:'#edb77a',S:'#b87553',k:'#213942',Y:'#fede83',y:'#eba14f',t:'#264856',T:'#4c8286',B:'#733d37',b:'#ba6d51'};
let courierSprite;
export function drawCourier(g,stride=0,airborne=false) {
  if (!courierSprite) {
    courierSprite = g.canvas.ownerDocument.createElement('canvas');
    courierSprite.width = 14;
    courierSprite.height = courierRows.length;
    const paint = courierSprite.getContext('2d');
    for (let y=0;y<courierRows.length;y++) {
      const row=courierRows[y];
      for (let x=0;x<row.length;x++) {
        const color=courierInk[row[x]];
        if (color) { paint.fillStyle=color; paint.fillRect(x,y,1,1); }
      }
    }
  }
  g.drawImage(courierSprite,-8,-20);
  g.fillStyle='#253840';
  g.fillRect(-4-stride,-5-(airborne?2:0),4,4);
  g.fillRect(1+stride,-5,4,4);
}
