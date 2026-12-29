// Public API kept stable: types and the error class used to be declared in this file.
export * from './repair/types';


import { repairQueries } from './repair/queries';
import { repairPhotos } from './repair/photos';
import { repairDefects } from './repair/defects';

export const repairService = {
  ...repairQueries,
  ...repairPhotos,
  ...repairDefects,
};
