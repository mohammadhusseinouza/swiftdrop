import { z } from 'zod';
import { PHONE_MAX_LENGTH, phoneFormatIssue } from '../../../lib/phoneFormat';
import type { CreateCustomerOrderRequestBody } from '../../../services/customerOrderRequestsApi';

/**
 * Customer "New request" form (OR.6, requirements §57.2). Mirrors the backend
 * CreateOrderRequestSchema for usability only — the server re-validates
 * everything and never trusts the client. Strings throughout (React Hook
 * Form); money stays a string end-to-end, never a float.
 *
 * Deliberately absent: customer, order type, delivery fee, payment type /
 * methods, prepaid amounts, drivers — the company sets those.
 */

const MONEY_RE = /^\d+(?:\.\d{1,2})?$/;
const INT_RE = /^\d+$/;

const checkPhone = (value: string, ctx: z.RefinementCtx) => {
  if (value === '') return;
  const issue = phoneFormatIssue(value);
  if (issue) ctx.addIssue({ code: 'custom', message: issue });
};

export const customerRequestSchema = z.object({
  receiverName: z.string().trim().min(1, 'Receiver name is required').max(200, 'At most 200 characters'),
  receiverPhone: z
    .string()
    .trim()
    .min(1, 'Phone is required')
    .max(PHONE_MAX_LENGTH, `At most ${PHONE_MAX_LENGTH} characters`)
    .superRefine(checkPhone),
  receiverAltPhone: z.string().trim().max(PHONE_MAX_LENGTH, `At most ${PHONE_MAX_LENGTH} characters`).superRefine(checkPhone),
  receiverAreaId: z.string().min(1, 'Select an area').pipe(z.uuid('Select an area')),
  receiverAddress: z.string().trim().min(1, 'Address is required').max(500, 'At most 500 characters'),
  receiverBuildingFloor: z.string().trim().max(200, 'At most 200 characters'),
  receiverMapLink: z.string().trim().max(1000, 'At most 1000 characters'),
  receiverInstructions: z.string().trim(),
  description: z.string().trim().min(1, 'Tell us what is in the parcel'),
  packageCount: z
    .string()
    .trim()
    .refine((v) => v === '' || (INT_RE.test(v) && v !== '0' && !/^0\d/.test(v)), 'Enter a whole number of 1 or more'),
  packageNotes: z.string().trim(),
  orderAmount: z
    .string()
    .trim()
    .min(1, 'Order amount is required')
    .regex(MONEY_RE, 'Enter an amount with at most 2 decimals'),
  parcelIntakePreference: z.enum(['ALREADY_AT_COMPANY', 'DRIVER_COLLECTION'], {
    error: 'Choose how the parcel reaches us',
  }),
  customerNotes: z.string().trim(),
});

export type CustomerRequestFormValues = z.infer<typeof customerRequestSchema>;

export const CUSTOMER_REQUEST_DEFAULTS: CustomerRequestFormValues = {
  receiverName: '',
  receiverPhone: '',
  receiverAltPhone: '',
  receiverAreaId: '',
  receiverAddress: '',
  receiverBuildingFloor: '',
  receiverMapLink: '',
  receiverInstructions: '',
  description: '',
  packageCount: '1',
  packageNotes: '',
  orderAmount: '',
  parcelIntakePreference: 'ALREADY_AT_COMPANY',
  customerNotes: '',
};

/** Fields the server may report errors for (400 VALIDATION_ERROR mapping). */
export const CUSTOMER_REQUEST_FIELDS = new Set<string>(Object.keys(CUSTOMER_REQUEST_DEFAULTS));

const opt = (v: string): string | undefined => {
  const t = v.trim();
  return t === '' ? undefined : t;
};

/** The exact POST /customer/me/order-requests body. Never includes a customer id. */
export function toCreateCustomerOrderRequest(v: CustomerRequestFormValues): CreateCustomerOrderRequestBody {
  return {
    receiverName: v.receiverName.trim(),
    receiverPhone: v.receiverPhone.trim(),
    receiverAltPhone: opt(v.receiverAltPhone),
    receiverAreaId: v.receiverAreaId,
    receiverAddress: v.receiverAddress.trim(),
    receiverBuildingFloor: opt(v.receiverBuildingFloor),
    receiverMapLink: opt(v.receiverMapLink),
    receiverInstructions: opt(v.receiverInstructions),
    description: v.description.trim(),
    packageCount: v.packageCount.trim() === '' ? undefined : Number.parseInt(v.packageCount.trim(), 10),
    packageNotes: opt(v.packageNotes),
    orderAmount: v.orderAmount.trim(),
    parcelIntakePreference: v.parcelIntakePreference,
    customerNotes: opt(v.customerNotes),
  };
}
