import axios from 'axios';
async function run() {
  try {
    const res = await axios.post('http://localhost:3003/api/query', {
      query: 'My account was opened in 2010',
      use_case_id: 'banking_bot'
    });
    console.log(JSON.stringify(res.data, null, 2));
  } catch (err: any) {
    console.error(err.response?.data || err.message);
  }
}
run();
