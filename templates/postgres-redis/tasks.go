package main

import (
	"context"
	"log"

	"app/internal/db"

	"typhoon.dev/typhoon"
)

// changeChannel is the Redis pub/sub channel used to broadcast "something
// changed" across all server instances. Each instance subscribes and bumps its
// local Version LiveValue, which pushes a refetch signal to connected browsers.
const changeChannel = "tasks:changed"

// ListTasks returns every task, newest first. (GET — cacheable.)
func ListTasks(ctx context.Context, _ typhoon.Empty) ([]db.Task, error) {
	return queries.ListTasks(ctx)
}

// CreateTask inserts a new task and broadcasts the change. (POST.)
func CreateTask(ctx context.Context, p *CreateTaskParams) (db.Task, error) {
	task, err := queries.CreateTask(ctx, p.Title)
	if err != nil {
		return db.Task{}, err
	}
	broadcastChange(ctx)
	return task, nil
}

// ToggleTask flips a task's completed flag and broadcasts the change. (POST.)
func ToggleTask(ctx context.Context, p *TaskIDParams) (db.Task, error) {
	task, err := queries.ToggleTask(ctx, p.ID)
	if err != nil {
		return db.Task{}, err
	}
	broadcastChange(ctx)
	return task, nil
}

// DeleteTask removes a task and broadcasts the change. (POST.)
func DeleteTask(ctx context.Context, p *TaskIDParams) (typhoon.Empty, error) {
	if err := queries.DeleteTask(ctx, p.ID); err != nil {
		return nil, err
	}
	broadcastChange(ctx)
	return nil, nil
}

// broadcastChange publishes to Redis so every instance (including this one) bumps
// its Version LiveValue. Failures are logged but never block the request.
func broadcastChange(ctx context.Context) {
	if err := rdb.Publish(ctx, changeChannel, "1").Err(); err != nil {
		log.Printf("redis publish: %v", err)
	}
}

// watchChanges subscribes to the change channel and bumps the Version LiveValue
// on every message. Run this in a background goroutine.
func watchChanges(ctx context.Context) {
	sub := rdb.Subscribe(ctx, changeChannel)
	defer sub.Close()

	for {
		select {
		case <-ctx.Done():
			return
		case msg := <-sub.Channel():
			if msg == nil {
				return
			}
			version.Update(func(v *Version) *Version {
				return &Version{Value: v.Value + 1}
			})
		}
	}
}
