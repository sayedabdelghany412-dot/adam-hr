// ADAM HR - configuration (filled in during deployment - see docs/DEPLOYMENT_GUIDE.md).
window.APP_CONFIG = {
  supabaseUrl: 'https://dnflqpcyvuwhicmzqnqk.supabase.co',
  // public "anon" key: safe in the browser because every table is protected by row-level security
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRuZmxxcGN5dnV3aGljbXpxbnFrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MjM3NTEsImV4cCI6MjExMjI5OTc1MX0.vD7zsypT6Yx_IyzI8J1TL04AAI_arDsZQocgpCR0eNw',
  attachmentsBucket: 'hr-attachments',
  functionName: 'adam-hr',
};
