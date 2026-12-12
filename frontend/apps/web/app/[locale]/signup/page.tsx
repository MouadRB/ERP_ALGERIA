import { Box, Button, Paper, Typography } from "@mui/material";
import Link from "next/link";

// Next.js 15: route params arrive as a Promise.
export default async function SignupPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#F5F6FA",
        padding: 3
      }}
    >
      <Paper
        elevation={6}
        sx={{
          maxWidth: 480,
          width: "100%",
          borderRadius: 3,
          padding: 4,
          textAlign: "center"
        }}
      >
        <Typography variant="h4" fontWeight={700} gutterBottom>
          Inscription
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          La page d&apos;inscription arrive bientot.
        </Typography>
        <Button
          component={Link}
          href={`/${locale}/login`}
          variant="contained"
          sx={{
            backgroundColor: "#4D3C8B",
            borderRadius: 2,
            paddingX: 3,
            "&:hover": { backgroundColor: "#43337A" }
          }}
        >
          Retour a la connexion
        </Button>
      </Paper>
    </Box>
  );
}
