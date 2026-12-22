import { StyleSheet } from 'react-native';

// Transparent finishes keep the model's colours for selections, discrepancies
// and hints. Native backgrounds follow the moving face without adding hit areas.
export const finishes = StyleSheet.create({
  piece: {
    experimental_backgroundImage: 'linear-gradient(155deg, #ffffffaa 0%, #ffffff00 40%, #ffffff00 62%, #25345a42 100%)',
  },
  rod: {
    experimental_backgroundImage: 'linear-gradient(90deg, #15536936 0%, #ffffff50 23%, #ffffff00 57%, #183b632b 100%)',
  },
  bottle: {
    experimental_backgroundImage: 'linear-gradient(90deg, #113c6040 0%, #ffffff99 14%, #ffffff20 27%, #ffffff00 68%, #124a6348 100%)',
  },
  chocolate: {
    experimental_backgroundImage: 'linear-gradient(145deg, #f8ccaa 0%, #bf7750 14%, #965337 68%, #763d2a 100%)',
  },
  chocolateGuide: { backgroundColor: '#F7DDBF' },
  inlay: {
    position: 'absolute', top: '11%', bottom: '11%', left: '7%', right: '7%',
    borderRadius: 6, borderWidth: 3, borderTopColor: '#763d2a40', borderLeftColor: '#763d2a40',
    borderRightColor: '#ffffff50', borderBottomColor: '#ffffff50',
  },
});
