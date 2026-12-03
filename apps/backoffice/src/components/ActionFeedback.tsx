import { Failure } from './Feedback';

export function ActionFeedback({ error, message }: { error: string; message: string }) {
  return (
    <>
      {error && <Failure message={error} />}
      {message && (
        <p className="action-feedback" role="status">
          {message}
        </p>
      )}
    </>
  );
}
