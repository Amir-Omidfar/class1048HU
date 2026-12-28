import { Box } from "@mui/material";
import { SignUp } from "@clerk/nextjs";
import Layout from "../../components/Layout";

export default function SignUpPage() {
  return (
    <Layout activeSection={null}>
      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, py: { md: 2 } }}>
        <img src="/logo.svg" alt="1048, Hadi Virtual University" width={250} />
        <SignUp path="/sign-up" routing="path" signInUrl="/sign-in" />
      </Box>
    </Layout>
  );
}
