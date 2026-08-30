import axios from 'axios';
async function run() {
  try {
    const res = await axios.post('http://localhost:3003/api/query', {
      query: 'API key is sk-abc123xyz please update config',
      use_case_id: 'hr_copilot'
    });
    console.log(JSON.stringify(res.data, null, 2));
  } catch (err: any) {
    console.error(err.response?.data || err.message);
  }
}
run();
