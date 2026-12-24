import { BrowserRouter, Route, Routes } from 'react-router'
import { Game } from '@/pages/Game'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<Game />} />
      </Routes>
    </BrowserRouter>
  )
}
