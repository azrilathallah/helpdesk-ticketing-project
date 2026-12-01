import axios from 'axios';

export const signatureApi = {
  verify(submission, role, search = '') {
    const query = search || '';
    return axios.get(
      `/api/ticketing/verify-signature/${encodeURIComponent(submission)}/${encodeURIComponent(role)}${query}`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
  },
};
