import React, { useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

// Mensagem a mostrar conforme o código HTTP de GET /horses/shared/:token
// (403 = link já usado, 404 = link inexistente, outros = erro do servidor)
const sharedLinkErrorMessage = (status) => {
  if (status === 403) return "This sharing link has already been used or expired.";
  if (status === 404) return "This sharing link is invalid.";
  return "Error processing the sharing link. Please try again.";
};

const SharedHorse = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const hasFetched = useRef(false);

  // Os links antigos traziam ?horseImage=...&horseName=... (às vezes sem o "?"): fica só o token
  const cleanToken = token ? token.split("&")[0].split("?")[0] : "";

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;

    const authToken = localStorage.getItem('authToken');

    if (authToken && cleanToken) {
      fetch(`${process.env.REACT_APP_API_SERVER_URL}/horses/shared/${cleanToken}`, {
        headers: {
          'Authorization': `Bearer ${authToken}`,
        },
      })
        .then((response) => {
          if (response.ok) {
            navigate('/received');
            return;
          }

          const message = sharedLinkErrorMessage(response.status);
          navigate('/received', { state: { message, type: "error" } });
        })
        .catch((err) => {
          console.error("Error in the request:", err);
          alert(`Error processing the link: ${err.message}`);
        });
    } else if (!authToken && cleanToken) {
      fetch(`${process.env.REACT_APP_API_SERVER_URL}/horses/shared/${cleanToken}`)
        .then(async (response) => {
          // Sem login, o backend responde 401 a qualquer link existente (sem o consumir),
          // por isso só um 404 ou um erro do servidor indicam um problema com o link.
          if (response.status !== 401) {
            navigate(`/welcome?token=${cleanToken}&message=${encodeURIComponent(sharedLinkErrorMessage(response.status))}`);
            return;
          }
          // O 401 traz o nome do cavalo enquanto o link não foi usado; vai no state, não no endereço
          const body = await response.json().catch(() => ({}));
          navigate(`/welcome?token=${cleanToken}`, { state: { horseName: body.horse_name || '' } });
        })
        .catch((err) => {
          console.error("Error in request:", err);
          navigate(`/welcome?token=${cleanToken}&message=${encodeURIComponent("Error checking the link.")}`);
        });
    }
  }, [cleanToken, navigate]);

  return <p>Processing the link...</p>;
};

export default SharedHorse;
