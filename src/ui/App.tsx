import Box from '@mui/material/Box';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { I18nextProvider } from 'react-i18next';

import type { Translations } from './i18n/translations';
import { theme } from './theme';
import { TitleScreen } from './TitleScreen';

export function App({ translations }: { readonly translations: Translations }) {
  return (
    <I18nextProvider i18n={translations.i18n}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box
          component="main"
          sx={{
            boxSizing: 'border-box',
            minHeight: '100dvh',
            paddingTop: 'env(safe-area-inset-top)',
            paddingRight: 'env(safe-area-inset-right)',
            paddingBottom: 'env(safe-area-inset-bottom)',
            paddingLeft: 'env(safe-area-inset-left)',
          }}
        >
          <TitleScreen languages={translations.languages} />
        </Box>
      </ThemeProvider>
    </I18nextProvider>
  );
}
