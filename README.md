# CodeforcesGO
![codeforcesgoimg](https://i.ibb.co/99TQJH6Y/Screenshot-from-2026-05-03-14-34-57.png)

## Idea

It’s a small app where people can **play coding battles** using Codeforces problems instead of solving alone.

You can:
- create a room with a friend
- or join matchmaking
- get a random problem
- whoever solves it first wins

## What the backend does

- handles users (register / login)
- creates rooms
- matches players
- gets problems from Codeforces
- checks submissions to decide the winner
- stores data in SQLite

## How it works (very short)

Example:
- you create a room  
- backend picks a problem  
- another player joins  
- both solve → backend checks CF → winner  

## Run

```bash
cd backend
go run .
