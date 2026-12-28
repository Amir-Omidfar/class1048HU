import { Box } from "@mui/material";
import { SignIn } from "@clerk/nextjs";
import Layout from "../../components/Layout";

export default function SignInPage() {
  return (
    <Layout activeSection={null}>
      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, py: { md: 2 } }}>
        <img src="/logo.svg" alt="1048, Hadi Virtual University" width={250} />
        <SignIn path="/sign-in" routing="path" signUpUrl="/sign-up" />
      </Box>
    </Layout>
  );
}
