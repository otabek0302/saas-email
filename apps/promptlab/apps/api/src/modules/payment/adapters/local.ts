import { Provider } from '@nestjs/common';
import { PaymentPortImpl } from '../port.js';

export const PAYMENT_PORT = Symbol('PAYMENT_PORT');

export const paymentLocalProvider: Provider = {
  provide: PAYMENT_PORT,
  useClass: PaymentPortImpl,
};
