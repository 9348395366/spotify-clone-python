import React from 'react'
import Player from './components/Player'

export default function App(){
  return (
    <div className="app">
      <aside className="sidebar"> 
        <h2>Lets Nacho</h2>
      </aside>
      <main className="main">
        <Player />
      </main>
    </div>
  )
}
