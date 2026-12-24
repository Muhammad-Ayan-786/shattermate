import { BrowserRouter, Route, Routes } from 'react-router'
import { Look } from '@/pages/Look'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<Look />} />
      </Routes>
    </BrowserRouter>
  )
}
