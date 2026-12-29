// The page of film.mts (lane/open-fire): the venice-hub rig's page (any mode through the real harness), and the running host on window.
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
const add = AdventureHost.prototype.addActor;
AdventureHost.prototype.addActor = function (this: AdventureHost, a) { (window as unknown as { __host: AdventureHost }).__host = this; return add.call(this, a); };
void import('../venice-hub/hub-entry');
