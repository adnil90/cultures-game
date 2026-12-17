import { createTheme } from '@mui/material/styles';

const systemFontStack = [
  'system-ui',
  '-apple-system',
  '"Segoe UI"',
  'Roboto',
  '"Helvetica Neue"',
  'Arial',
  'sans-serif',
  '"Apple Color Emoji"',
  '"Segoe UI Emoji"',
].join(',');

export const theme = createTheme({
  cssVariables: true,
  colorSchemes: { light: true, dark: true },
  typography: { fontFamily: systemFontStack },
});
