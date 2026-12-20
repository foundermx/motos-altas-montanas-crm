"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type Props = React.ComponentProps<typeof Button> & {
  pending?: boolean;
  /**
   * Whether the form has changes to send (`form.formState.isDirty`). `false` disables the button:
   * with nothing modified there is nothing to save. Leave it out for actions that need no edit.
   */
  dirty?: boolean;
};

export function SubmitButton({ pending, dirty, children, disabled, ...props }: Props) {
  return (
    <Button type="submit" disabled={pending || disabled || dirty === false} {...props}>
      {pending ? <Spinner /> : null}
      {children}
    </Button>
  );
}
