interface Props {
  message: string
}

export function ErrorState({ message }: Props) {
  return (
    <div className="notice notice-error plate" role="alert">
      {message}
    </div>
  )
}
