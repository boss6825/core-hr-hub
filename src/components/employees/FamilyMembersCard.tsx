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
import { Loader2, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

const RELATIONSHIPS = ["Spouse", "Child", "Parent", "Sibling", "Other"] as const;

interface FamilyMember {
  id: string;
  full_name: string;
  relationship: string;
  date_of_birth: string | null;
  phone: string | null;
}

interface FamilyMembersCardProps {
  employeeId: string;
}

export function FamilyMembersCard({ employeeId }: FamilyMembersCardProps) {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState("");
  const [relationship, setRelationship] = useState<string>("Spouse");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [phone, setPhone] = useState("");

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["family-members", employeeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_family_members")
        .select("id, full_name, relationship, date_of_birth, phone")
        .eq("employee_id", employeeId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as FamilyMember[];
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["family-members", employeeId] });

  const addMember = useMutation({
    mutationFn: async () => {
      const name = fullName.trim();
      if (!name) throw new Error("Enter a name");
      const { error } = await supabase.from("employee_family_members").insert({
        employee_id: employeeId,
        full_name: name,
        relationship,
        date_of_birth: dateOfBirth || null,
        phone: phone.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setFullName("");
      setDateOfBirth("");
      setPhone("");
      invalidate();
      toast.success("Family member added");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not add this family member");
    },
  });

  const removeMember = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("employee_family_members").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Family member removed");
    },
    onError: () => toast.error("Could not remove this family member"),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Users className="h-5 w-5 text-primary" aria-hidden="true" />
          Family
        </CardTitle>
        <CardDescription>Spouse, children, parents, and other dependents.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : members.length === 0 ? (
          <p className="text-sm text-muted-foreground">No family members yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border">
            {members.map((member) => (
              <li key={member.id} className="flex items-start justify-between gap-3 px-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{member.full_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {member.relationship}
                    {member.date_of_birth ? ` · ${member.date_of_birth}` : ""}
                    {member.phone ? ` · ${member.phone}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${member.full_name}`}
                  disabled={removeMember.isPending}
                  onClick={() => removeMember.mutate(member.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`family-name-${employeeId}`}>Name</Label>
            <Input
              id={`family-name-${employeeId}`}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Full name"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`family-relationship-${employeeId}`}>Relationship</Label>
            <Select value={relationship} onValueChange={setRelationship}>
              <SelectTrigger id={`family-relationship-${employeeId}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RELATIONSHIPS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`family-dob-${employeeId}`}>Date of birth</Label>
            <Input
              id={`family-dob-${employeeId}`}
              type="date"
              value={dateOfBirth}
              onChange={(event) => setDateOfBirth(event.target.value)}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`family-phone-${employeeId}`}>Phone</Label>
            <Input
              id={`family-phone-${employeeId}`}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Optional"
            />
          </div>
          <div className="sm:col-span-2">
            <Button
              type="button"
              disabled={addMember.isPending || fullName.trim().length === 0}
              onClick={() => addMember.mutate()}
            >
              {addMember.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add family member
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
