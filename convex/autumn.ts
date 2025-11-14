import { Autumn } from '@useautumn/convex';
import { components } from './_generated/api';
import { authComponent } from './auth';

const autumnSecretKey = process.env.AUTUMN_SECRET_KEY;
if (!autumnSecretKey) {
  throw new Error(
    'AUTUMN_SECRET_KEY environment variable is required but not set. Please configure it in your Convex dashboard or environment variables.',
  );
}

export const autumn = new Autumn(components.autumn, {
  secretKey: autumnSecretKey,
  identify: async (ctx: any) => {
    try {
      const user = await authComponent.getAuthUser(ctx);
      if (!user._id) return null;

      return {
        customerId: user._id as string,
        customerData: {
          name: user.name,
          email: user.email,
        },
      };
    } catch {
      return null;
    }
  },
});

/**
 * These exports are required for our react hooks and components
 */
export const {
  track,
  cancel,
  query,
  attach,
  check,
  checkout,
  usage,
  setupPayment,
  createCustomer,
  listProducts,
  billingPortal,
  createReferralCode,
  redeemReferralCode,
  createEntity,
  getEntity,
} = autumn.api();
