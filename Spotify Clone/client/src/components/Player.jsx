import React, { useEffect, useState, useRef } from 'react'

export default function Player(){
  const [songs, setSongs] = useState([])
  const [current, setCurrent] = useState(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const audioRef = useRef(new Audio())

  useEffect(()=>{
    fetch('/api/songs').then(r=>r.json()).then(s=>{ setSongs(s); if (s && s[0]) setCurrent(s[0]) })
  }, [])

  useEffect(()=>{
    if (!current) return
    audioRef.current.src = current.audio
    audioRef.current.load()
    if (isPlaying) audioRef.current.play()
  }, [current])

  useEffect(()=>{
    const a = audioRef.current
    const onEnd = ()=> setIsPlaying(false)
    a.addEventListener('ended', onEnd)
    return ()=> a.removeEventListener('ended', onEnd)
  }, [])

  function togglePlay(){
    if (!current) return
    if (isPlaying){
      audioRef.current.pause(); setIsPlaying(false)
    } else {
      audioRef.current.play(); setIsPlaying(true)
    }
  }

  return (
    <div className="player-root">
      <div className="player-top">
        <h3>Now Playing</h3>
        <div className="now">
          {current ? (
            <div>
              <img src={current.cover} alt="cover"/>
              <div>{current.title} — {current.artist}</div>
            </div>
          ) : <div>Loading...</div>}
        </div>
        <div className="controls">
          <button onClick={togglePlay} className="playbtn">{isPlaying ? 'Pause' : 'Play'}</button>
        </div>
      </div>

      <div className="library">
        <h4>Library</h4>
        <ul>
          {songs.map((s,i)=> (
            <li key={s.id} onClick={()=>{ setCurrent(s); setIsPlaying(true); }}>
              {s.title} — {s.artist}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
