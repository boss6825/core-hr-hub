import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const DomainWhitelistSettings = () => {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Company email</CardTitle>
        <CardDescription>Sign-in is limited to the QuicHub team.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Only <span className="font-medium text-foreground">@quichub.com</span> addresses can be created or used to sign in. Other email domains are rejected.
      </CardContent>
    </Card>
  );
};

export default DomainWhitelistSettings;
