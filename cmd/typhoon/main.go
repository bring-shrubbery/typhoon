package main

import (
	"fmt"

	"github.com/alecthomas/kong"
	"typhoon.dev/cmd/typhoon/internal/check"
	"typhoon.dev/cmd/typhoon/internal/dev"
	"typhoon.dev/cmd/typhoon/internal/gen"
)

type CLI struct {
	Version  VersionCmd `cmd:"" help:"Print version information."`
	Gen      gen.Cmd    `cmd:"" help:"Generate TypeScript types and manifest."`
	Check    check.Cmd  `cmd:"" help:"Validate exports and types without generating files."`
	Devtools dev.Cmd    `cmd:"" hidden:"" help:"Start devtools server (used by vite plugin)."`
}

type VersionCmd struct{}

func (c *VersionCmd) Run() error {
	fmt.Println(Version())
	return nil
}

func main() {
	cli := &CLI{}
	ctx := kong.Parse(cli,
		kong.Name("typhoon"),
		kong.Description("Typhoon CLI for code generation and development tools."),
		kong.UsageOnError(),
	)
	err := ctx.Run()
	ctx.FatalIfErrorf(err)
}
