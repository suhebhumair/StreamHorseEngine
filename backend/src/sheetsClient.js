const { google } = require('googleapis');
const path = require('path');

const auth = new google.auth.GoogleAuth({
  keyFile: path.resolve(__dirname, '../credentials.json'),
  scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly']
});

module.exports = {
  getSheetsClient: () => google.sheets({ version: 'v4', auth })
};
