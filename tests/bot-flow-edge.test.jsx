import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Position } from '@xyflow/react';
import { FlowEdge } from '@/components/bots/FlowEdge.jsx';
import { EditorContext } from '@/components/bots/editor-context.js';

const geometry = {
  sourceX: 0,
  sourceY: 0,
  targetX: 300,
  targetY: 0,
  sourcePosition: Position.Right,
  targetPosition: Position.Left,
};

describe('flow connection control', () => {
  it('disconnects only the clicked connection and preserves the nodes and other connections', () => {
    const bubbled = vi.fn();
    function Graph() {
      const [edges, setEdges] = useState([
        { id: 'one', source: 'start', target: 'media' },
        { id: 'two', source: 'media', target: 'end' },
      ]);
      return (
        <EditorContext.Provider
          value={{
            removeEdge: (id) => setEdges((current) => current.filter((edge) => edge.id !== id)),
            readOnly: false,
          }}
        >
          <p>Start node</p>
          <p>Media node</p>
          <p>End node</p>
          <svg onClick={bubbled}>
            {edges.map((edge) => (
              <g className="react-flow__edge" key={edge.id}>
                <FlowEdge {...geometry} {...edge} />
              </g>
            ))}
          </svg>
        </EditorContext.Provider>
      );
    }
    const { container } = render(<Graph />);
    expect(container.querySelector('foreignObject')).toHaveAttribute('x', '134');
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect start to media' }));
    expect(screen.queryByRole('button', { name: 'Disconnect start to media' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect media to end' })).toBeInTheDocument();
    expect(screen.getByText('Media node')).toBeInTheDocument();
    expect(screen.getByText('Start node')).toBeInTheDocument();
    expect(screen.getByText('End node')).toBeInTheDocument();
    expect(bubbled).not.toHaveBeenCalled();
  });
  it('does not allow connection removal in a read-only graph', () => {
    render(
      <EditorContext.Provider value={{ readOnly: true }}>
        <svg>
          <FlowEdge {...geometry} id="edge" source="a" target="b" />
        </svg>
      </EditorContext.Provider>,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
