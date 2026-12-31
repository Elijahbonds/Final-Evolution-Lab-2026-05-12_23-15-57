// The page of party.mts (lane/world-change): city-c10's rig entry (the real mode, a party connection from the address), with the host on
// window and a hand on it. Read-only: nothing here ships.
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
const add = AdventureHost.prototype.addActor;
AdventureHost.prototype.addActor = function (this: AdventureHost, a) { (window as unknown as { __host: AdventureHost }).__host = this; return add.call(this, a); };
void import('../city-c10/entry.mjs');
