import { Card } from "@/shared/components/ui/card";

import { Header } from "./formCard/Header";
import { CardContent } from "@/shared/components/ui/card";
import type { LoginProps, FormFields } from "../types";
import { Form } from "./formCard/Fields";

export function Login({
  onRequestMode,
  onLogin,
  error,
}: LoginProps) {
  const formFields: FormFields[] = [
    { id: "email", label: "Email", type: "email" },
    { id: "password", label: "Password", type: "password" },
  ];

  const handleSubmit = async (values: Record<string, string>) => {
    await onLogin(values);
  };

  return (
    <Card className="h-full rounded-2xl border border-amber-900/40 bg-linear-to-b from-stone-900 via-neutral-900 to-black text-stone-100 shadow-2xl shadow-black/60 justify-center">
      <Header
        cardTitle={"Log in"}
        cardDescription="Don't have an account?"
        togglePageName="Sign up for free"
        toggleTarget="signup"
        onRequestMode={onRequestMode}
      />
      <CardContent className="flex flex-col gap-2 md:gap-4 px-8 md:px-20">
        <Form
          formFields={formFields}
          onSubmit={handleSubmit}
          submitLabel="Log in"
          isLoading={false}
          error={error}
        />
      </CardContent>
    </Card>
  );
}
