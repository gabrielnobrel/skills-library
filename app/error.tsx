"use client";

export default function ErrorPage() {
  return (
    <div className="loading">
      <p>Não foi possível abrir a biblioteca. Verifique o banco de dados e tente de novo.</p>
      <button className="main" onClick={() => location.reload()}>Tentar de novo</button>
    </div>
  );
}
