import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import StaffGuard from './components/StaffGuard'
import Reception from './pages/Reception'
import TV from './pages/TV'
import Doctor from './pages/Doctor'
import Reports from './pages/Reports'
import Track from './pages/Track'
export default function App(){return <Routes><Route element={<Layout/>}><Route path="/" element={<StaffGuard><Reception/></StaffGuard>}/><Route path="/tv" element={<TV/>}/><Route path="/doctor" element={<StaffGuard><Doctor/></StaffGuard>}/><Route path="/reports" element={<StaffGuard><Reports/></StaffGuard>}/></Route><Route path="/track/:token" element={<Track/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>}