// Public API kept stable: these used to be declared in this file.
export * from './hoist/types';
export { hoistCondition, HOIST_BRAKE_ALTERNATIVES, hoistCompleteness, hoistTreeCompleteness } from './hoist/helpers';

import { hoistCampaignApi } from './hoist/campaign';
import { hoistPhotoApi } from './hoist/photos';
import { hoistGroupApi } from './hoist/groups';

export const hoistCertificationService = {
  ...hoistCampaignApi,
  ...hoistPhotoApi,
  ...hoistGroupApi,
};
