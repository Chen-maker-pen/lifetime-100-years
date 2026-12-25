import { PAGODA, TEA } from '../open/thazin';
import { HUT, MARKET, MILL } from '../thazin/farm/layout';
import { open, type ScapePlaces } from './scape';

/** What sounds in Thazin Village. `at` turns the farm's metres into the page's own. */
export function thazinPlaces(at: (x: number, z: number) => { x: number; z: number }): ScapePlaces {
  return {
    sources: [
      { loop: 'market', ...at(-9.5, (MARKET.z0 + MARKET.z1) / 2), level: 0.55, range: 50, hours: open(5.5, 18, 1.5) },
      { loop: 'mill', ...at((MILL.x0 + MILL.x1) / 2, (MILL.z0 + MILL.z1) / 2), level: 0 },
      { loop: 'teaShop', ...at(TEA.x, TEA.z), hours: open(5, 21) },
      // frogs of the paddies are loudest by the water
      { loop: 'frogs', ...at(HUT.x1 + 6, 18), level: 0.4, range: 50, hours: (h) => (h > 18.5 || h < 5.5 ? 1 : 0) },
    ],
    pagodas: [{ ...at(PAGODA.x, PAGODA.z), y: 1 }],
    radios: [{ ...at(TEA.x, TEA.z), y: 1.5, station: 2, hours: open(5.5, 21, 0.5) }],
  };
}
