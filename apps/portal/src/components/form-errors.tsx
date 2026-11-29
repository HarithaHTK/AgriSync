import { Message } from "primereact/message";

/** Error messages shown at the top of a form (client validation or backend messages). */
export function FormErrors({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return (
    <div className="flex flex-column gap-2" role="alert">
      {errors.map((m) => (
        <Message key={m} severity="error" text={m} className="w-full justify-content-start" />
      ))}
    </div>
  );
}
