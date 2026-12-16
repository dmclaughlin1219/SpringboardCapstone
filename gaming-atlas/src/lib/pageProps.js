// getServerSideProps can only return plain JSON. Query results contain Date objects
// (timestamps from pg), which Next refuses to serialize, so props go through a JSON round
// trip: dates become the same ISO strings the API sends.
export function toProps(value) {
  return JSON.parse(JSON.stringify(value));
}
