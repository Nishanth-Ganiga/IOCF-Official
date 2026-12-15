// The sheet's dataset with the Trade Window's squad changes on top (src/data/commandCenter/squadChanges.mjs). Used for the Command Center's
// rosters and rankings and for the public data. If the store cannot be read the dataset is returned as it is.
import { applySquadChanges, squadEvents } from '../../src/data/commandCenter/squadChanges.mjs';

export async function withSquadChanges(dataset, store) {
  try {
    return applySquadChanges(dataset, squadEvents(await store.auctionList()));
  } catch {
    return dataset;
  }
}
