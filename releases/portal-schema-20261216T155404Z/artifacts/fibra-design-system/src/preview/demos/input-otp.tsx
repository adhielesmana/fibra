import { useState } from 'react';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from '../../components/ui/input-otp';

export function InputOtpDemo() {
  const [code, setCode] = useState('');

  return (
    <div className="grid gap-4">
      <InputOTP
        maxLength={6}
        value={code}
        onChange={setCode}
        aria-label="Six-digit transfer verification code"
      >
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {code.length === 6
          ? 'Verification code entered.'
          : `${code.length} of 6 digits entered.`}
      </p>
    </div>
  );
}
