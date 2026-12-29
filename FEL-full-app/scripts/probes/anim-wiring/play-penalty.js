// penalties: the bot plays; at 4 s and 12 s the mode's own probe seam scores one, so the scorer's answer can be filmed
const c = g.scene.metadata.felCourt; if (c && c.kick && ((g.t > 4 && !g.mem.a) || (g.t > 12 && !g.mem.b))) { if (g.mem.a) g.mem.b = true; g.mem.a = true; c.kick('goal'); }
return 'mash';
