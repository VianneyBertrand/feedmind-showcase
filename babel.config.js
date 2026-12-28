module.exports = process.env.NODE_ENV !== 'production'
  ? { presets: ['next/babel'], plugins: [['designmd-live/babel-plugin']] }
  : { presets: ['next/babel'] };
