import { Routes, Route } from 'react-router-dom'
import Home from '../pages/Home'
import Benford from '../pages/Benford'
import Zipf from '../pages/Zipf'
import GuitarTunerPost from '../pages/GuitarTunerPost'
export default function Main() {
    return (
        <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/benford" element={<Benford />} />
            <Route path="/zipf" element={<Zipf />} />
            <Route path="/guitar-tuning" element={<GuitarTunerPost />} />
        </Routes>
    )
}