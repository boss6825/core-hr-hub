import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

type StaffRole = "employee" | "manager" | "hr" | "admin";

export function CreateStaffLogins() {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("employee");
  const [resetEmail, setResetEmail] = useState("");
  const [resetPassword, setResetPassword] = useState("");

  const { data: accounts = [] } = useQuery({
    queryKey: ["staff-usernames"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("staff_usernames")
        .select("username, email, created_at")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const createAccount = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("create_staff_account", {
        _full_name: fullName.trim(),
        _username: username.trim().toLowerCase(),
        _email: email.trim().toLowerCase(),
        _password: password,
        _role: role,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setFullName("");
      setUsername("");
      setEmail("");
      setPassword("");
      setRole("employee");
      queryClient.invalidateQueries({ queryKey: ["staff-usernames"] });
      toast.success("Account created. They can sign in with that username or email.");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not create the account");
    },
  });

  const updatePassword = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("set_staff_password", {
        _email: resetEmail.trim().toLowerCase(),
        _password: resetPassword,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setResetPassword("");
      toast.success("Password updated");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not update the password");
    },
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Team logins</CardTitle>
          <CardDescription>
            Create a username, @quichub.com email, and password. Only these addresses can sign in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              createAccount.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="staff-name">Name</Label>
              <Input id="staff-name" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-username">Username</Label>
              <Input
                id="staff-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="off"
                placeholder="shalini"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-email">Email</Label>
              <Input
                id="staff-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@quichub.com"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-password">Password</Label>
              <Input
                id="staff-password"
                type="text"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-role">Role</Label>
              <Select value={role} onValueChange={(value) => setRole(value as StaffRole)}>
                <SelectTrigger id="staff-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employee">Employee</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="hr">HR</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={createAccount.isPending}>
                {createAccount.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create login
              </Button>
            </div>
          </form>

          {accounts.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border text-sm">
              {accounts.map((account) => (
                <li key={account.username} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                  <span className="font-medium">{account.username}</span>
                  <span className="text-muted-foreground">{account.email}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Set a new password</CardTitle>
          <CardDescription>Replace the password for an existing @quichub.com account.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              updatePassword.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="reset-staff-email">Email</Label>
              <Input
                id="reset-staff-email"
                type="email"
                value={resetEmail}
                onChange={(event) => setResetEmail(event.target.value)}
                placeholder="name@quichub.com"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reset-staff-password">New password</Label>
              <Input
                id="reset-staff-password"
                type="text"
                value={resetPassword}
                onChange={(event) => setResetPassword(event.target.value)}
                minLength={8}
                required
              />
            </div>
            <div>
              <Button type="submit" variant="outline" disabled={updatePassword.isPending}>
                {updatePassword.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Update password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
