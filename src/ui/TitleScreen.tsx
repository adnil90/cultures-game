import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

import { useGameText } from './i18n/useGameText';
import { LanguagePicker } from './LanguagePicker';

export function TitleScreen({
  languages,
}: {
  readonly languages: readonly string[];
}) {
  const text = useGameText();
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
      }}
    >
      <Typography variant="h4" component="h1">
        {text.title()}
      </Typography>
      <LanguagePicker languages={languages} />
    </Box>
  );
}
