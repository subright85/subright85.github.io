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
    rect(22,-1,3,3,'#453f41'); const blade=2+Math.abs(Math.sin(clock*28))*8;
    rect(24,-blade,2,blade*2,'#4d5559'); g.restore();
}
