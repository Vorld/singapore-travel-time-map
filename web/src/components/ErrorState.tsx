interface Props {
  message: string
}

export function ErrorState({ message }: Props) {
  return (
    <div className="notice notice-error" role="alert">
      {message}
    </div>
  )
}
